import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { resolveTelegramUser, tg } from "@/shared/api/telegram";
import { loginWithTelegram } from "@/shared/api/auth";
import { fetchKpi, postKpi, uploadAvatar, type KpiSnapshot } from "@/shared/api/client";
import { addDaysIso, daysBetween, todayIso } from "@/shared/lib/date";
import { mockBonuses, mockDaily, mockRefLinks, mockTotals, mockUser, mockXp } from "@/entities/mocks";
import type {
  Bonus,
  DateRange,
  KpiPeriod,
  KpiTotals,
  MetricPoint,
  ToastMessage,
  User,
} from "@/entities/types";
import { mockSeries } from "@/entities/mocks";

interface Adjust {
  clicks: number;
  payments: number;
  revenue: number;
}

interface RefLink {
  id: string;
  url: string;
  source: string;
  clicks: number;
}

type Theme = "light" | "dark";

interface AppContextValue {
  /* Данные */
  user: User;
  /** Загруженное фото (dataURL); null → фото Telegram или инициалы */
  avatar: string | null;
  setAvatar: (dataUrl: string | null) => void;
  period: KpiPeriod;
  setPeriod: (p: KpiPeriod) => void;
  /** Выбран произвольный диапазон дат (ТЗ §2.3) */
  range: DateRange;
  applyRange: (range: DateRange) => void;
  totals: KpiTotals;
  /** Итоги за неделю — всегда для дашборда */
  weekTotals: KpiTotals;
  series: MetricPoint[];
  /** Данные за неделю (для дашборда, не зависит от выбранного периода). */
  weekSeries: MetricPoint[];
  /** true — показатели текущего периода пришли из API, false — демо-данные */
  kpiLive: boolean;
  xp: number;
  bonuses: Bonus[];
  refLinks: RefLink[];

  /* Действия */
  addManualEntry: (type: "click" | "payment" | "revenue", value: number) => void;
  claimBonus: (id: string) => void;
  addRefLink: (url: string, source: string) => void;

  /* UI */
  toast: ToastMessage | null;
  notify: (text: string, tone?: ToastMessage["tone"]) => void;
  dismissToast: () => void;
  theme: Theme;
  toggleTheme: () => void;
  /** true — JWT получен; false — демо-режим; null — вход ещё выполняется */
  telegramAuthed: boolean | null;
}

const AppContext = createContext<AppContextValue | null>(null);

const zeroAdjust: Adjust = { clicks: 0, payments: 0, revenue: 0 };

/** Итоги из снимка API: план берём с сервера, иначе — демо-значения. */
function snapshotTotals(
  snap: KpiSnapshot,
  fallbackPlan: { clicks: number; revenue: number },
): KpiTotals {
  const prev = snap.prev ?? {
    clicks: snap.clicks,
    uniqueClicks: snap.uniqueClicks,
    payments: snap.payments,
    revenue: snap.revenue,
  };
  return {
    clicks: snap.clicks,
    uniqueClicks: snap.uniqueClicks,
    payments: snap.payments,
    revenue: snap.revenue,
    prev: {
      clicks: prev.clicks,
      payments: prev.payments,
      revenue: prev.revenue,
    },
    plan: snap.plan
      ? { clicks: snap.plan.clicks, revenue: snap.plan.revenue }
      : fallbackPlan,
  };
}

/** Точки графика из снимка API. */
function snapshotSeries(snap: KpiSnapshot): MetricPoint[] {
  return (snap.series ?? []).map(({ label, clicks, payments, revenue }) => ({
    label,
    clicks,
    payments,
    revenue,
  }));
}

export function AppProvider({ children }: { children: ReactNode }) {
  const tgUser = resolveTelegramUser();

  const user: User = {
    ...mockUser,
    id: tgUser.id,
    firstName: tgUser.first_name,
    lastName: tgUser.last_name,
    username: tgUser.username,
    photoUrl: tgUser.photo_url,
  };

  const [period, setPeriod] = useState<KpiPeriod>("week");
  const [avatar, setAvatarState] = useState<string | null>(
    () => localStorage.getItem("mp-avatar"),
  );
  const [range, setRange] = useState<DateRange>(() => ({
    from: addDaysIso(todayIso(), -13),
    to: todayIso(),
  }));
  const [adjust, setAdjust] = useState<Adjust>(zeroAdjust);
  /* KPI из API: текущий период и неделя для дашборда (null → моки) */
  const [live, setLive] = useState<{ key: string; totals: KpiTotals; series: MetricPoint[] } | null>(null);
  const [liveWeek, setLiveWeek] = useState<{ totals: KpiTotals; series: MetricPoint[]; xp: number } | null>(null);
  const [kpiVersion, setKpiVersion] = useState(0);
  const [bonuses, setBonuses] = useState<Bonus[]>(mockBonuses);
  const [refLinks, setRefLinks] = useState<RefLink[]>(mockRefLinks);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastId = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [theme, setTheme] = useState<Theme>(() => {
    const stored = localStorage.getItem("mp-theme") as Theme | null;
    if (stored) return stored;
    return tg?.colorScheme === "dark" ? "dark" : "light";
  });

  /* Применяем тему к документу */
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("mp-theme", theme);
  }, [theme]);

  /* Вход через Telegram: initData → JWT (тихо, best-effort) */
  const [telegramAuthed, setTelegramAuthed] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    loginWithTelegram().then((ok) => {
      if (!cancelled) setTelegramAuthed(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  /* Ключ выбранного периода: для произвольного — диапазон дат */
  const rangeKey = period === "custom" ? `${range.from}:${range.to}` : period;

  /* KPI выбранного периода из API (ТЗ §4.2): итоги, сравнение с прошлым, график */
  useEffect(() => {
    let cancelled = false;
    const days = Math.max(1, daysBetween(range.from, range.to));
    const fallbackPlan =
      period === "custom"
        ? { clicks: 250 * days, revenue: 30_000 * days }
        : mockTotals[period].plan;

    fetchKpi(
      period === "custom"
        ? { telegramId: user.id, from: range.from, to: range.to }
        : { telegramId: user.id, period },
    ).then((raw) => {
      if (cancelled) return;
      /* защита от устаревшего/неполного ответа API → моки */
      const snap = raw && typeof raw.clicks === "number" ? raw : null;
      setLive((prev) => {
        if (snap) {
          return {
            key: rangeKey,
            totals: snapshotTotals(snap, fallbackPlan),
            series: snapshotSeries(snap),
          };
        }
        /* API недоступен: оставляем последние удачные данные этого периода */
        return prev && prev.key === rangeKey ? prev : null;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [rangeKey, period, range, user.id, telegramAuthed, kpiVersion]);

  /* Неделя — для дашборда (не зависит от выбранного периода) */
  useEffect(() => {
    let cancelled = false;
    fetchKpi({ telegramId: user.id, period: "week" }).then((raw) => {
      if (cancelled) return;
      const snap = raw && typeof raw.clicks === "number" ? raw : null;
      setLiveWeek((prev) => {
        if (!snap) return prev;
        return {
          totals: snapshotTotals(snap, mockTotals.week.plan),
          series: snapshotSeries(snap),
          xp: typeof snap.xp === "number" ? snap.xp : mockXp,
        };
      });
    });

    return () => {
      cancelled = true;
    };
  }, [user.id, telegramAuthed, kpiVersion]);

  const notify = useCallback(
    (text: string, tone: ToastMessage["tone"] = "success") => {
      toastId.current += 1;
      setToast({ id: toastId.current, text, tone });
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 3500);
    },
    [],
  );

  const withAdjust = (base: KpiTotals): KpiTotals => ({
    ...base,
    clicks: base.clicks + adjust.clicks,
    uniqueClicks: base.uniqueClicks + Math.round(adjust.clicks * 0.8),
    payments: base.payments + adjust.payments,
    revenue: base.revenue + adjust.revenue,
  });

  /* Итоги произвольного периода: сумма дневных точек + окно сравнения */
  const rangeTotals = useMemo<KpiTotals>(() => {
    const points = mockDaily.filter((p) => p.date >= range.from && p.date <= range.to);
    const days = daysBetween(range.from, range.to);
    const prevFrom = addDaysIso(range.from, -days);
    const prevPoints = mockDaily.filter((p) => p.date >= prevFrom && p.date < range.from);

    const sum = (arr: typeof points, key: "clicks" | "payments" | "revenue") =>
      arr.reduce((s, p) => s + p[key], 0);

    const clicks = sum(points, "clicks");
    const payments = sum(points, "payments");
    const revenue = sum(points, "revenue");
    const hasPrev = prevPoints.length > 0;
    const prevClicks = hasPrev ? sum(prevPoints, "clicks") : clicks;
    const prevPayments = hasPrev ? sum(prevPoints, "payments") : payments;
    const prevRevenue = hasPrev ? sum(prevPoints, "revenue") : revenue;

    return {
      clicks,
      uniqueClicks: Math.round(clicks * 0.78),
      payments,
      revenue,
      prev: { clicks: prevClicks, payments: prevPayments, revenue: prevRevenue },
      plan: { clicks: 250 * days, revenue: 30_000 * days },
    };
  }, [range]);

  /* Живые данные текущего периода (null, если ещё загружены или API недоступен) */
  const liveCurrent = live && live.key === rangeKey ? live : null;

  const totals = useMemo<KpiTotals>(
    () =>
      withAdjust(
        liveCurrent?.totals ?? (period === "custom" ? rangeTotals : mockTotals[period]),
      ),
    [liveCurrent, period, rangeTotals, adjust],
  );

  const weekTotals = useMemo<KpiTotals>(
    () => withAdjust(liveWeek?.totals ?? mockTotals.week),
    [liveWeek, adjust],
  );

  const series = useMemo<MetricPoint[]>(() => {
    const base: MetricPoint[] = liveCurrent
      ? liveCurrent.series
      : period === "custom"
        ? mockDaily
            .filter((p) => p.date >= range.from && p.date <= range.to)
            .map(({ label, clicks, payments, revenue }) => ({ label, clicks, payments, revenue }))
        : mockSeries[period];

    if (base.length === 0) return [];
    const last = base[base.length - 1];
    const updated = [...base];
    updated[base.length - 1] = {
      ...last,
      clicks: last.clicks + adjust.clicks,
      payments: last.payments + adjust.payments,
      revenue: last.revenue + adjust.revenue,
    };
    return updated;
  }, [liveCurrent, period, range, adjust]);

  const weekSeries = useMemo<MetricPoint[]>(() => {
    const base = liveWeek ? liveWeek.series : mockSeries.week;
    if (base.length === 0) return [];
    const last = base[base.length - 1];
    const updated = [...base];
    updated[base.length - 1] = {
      ...last,
      clicks: last.clicks + adjust.clicks,
      payments: last.payments + adjust.payments,
      revenue: last.revenue + adjust.revenue,
    };
    return updated;
  }, [liveWeek, adjust]);

  /* XP по правилам ТЗ §4.2: 1 переход = 1 XP, 1 оплата = 10 XP, 1000 ₽ = 5 XP */
  const xp = useMemo(() => {
    const adjustXp = adjust.clicks * 1 + adjust.payments * 10 + (adjust.revenue / 1000) * 5;
    return Math.round((liveWeek ? liveWeek.xp : mockXp) + adjustXp);
  }, [liveWeek, adjust]);

  const addManualEntry = useCallback<AppContextValue["addManualEntry"]>(
    (type, value) => {
      if (!Number.isFinite(value) || value <= 0) return;

      const messages: Record<typeof type, string> = {
        click: `📈 +${value} переходов в KPI. Отличная работа!`,
        payment: `✅ +${value} оплат(ы) засчитаны. Так держать!`,
        revenue: `💰 +${new Intl.NumberFormat("ru-RU").format(value)} ₽ к выручке!`,
      };
      notify(messages[type]);

      /* Данные уходят на сервер → перечитываем KPI;
         API недоступен — считаем локально (демо-режим) */
      void postKpi({ telegramId: user.id, type, value }).then((ok) => {
        if (ok) {
          setKpiVersion((v) => v + 1);
          return;
        }
        setAdjust((prev) => ({
          clicks: prev.clicks + (type === "click" ? value : 0),
          payments: prev.payments + (type === "payment" ? value : 0),
          revenue: prev.revenue + (type === "revenue" ? value : 0),
        }));
      });
    },
    [notify, user.id],
  );

  const claimBonus = useCallback<AppContextValue["claimBonus"]>(
    (id) => {
      setBonuses((prev) =>
        prev.map((b) => (b.id === id ? { ...b, status: "paid" } : b)),
      );
      notify("✅ Бонус отправлен на вывод! Зачисление — до 24 часов.");
    },
    [notify],
  );

  const addRefLink = useCallback<AppContextValue["addRefLink"]>(
    (url, source) => {
      setRefLinks((prev) => [
        ...prev,
        { id: `r${Date.now()}`, url, source: source || "Новая ссылка", clicks: 0 },
      ]);
      notify("🔗 Реферальная ссылка привязана к твоему Telegram ID!");
    },
    [notify],
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const applyRange = useCallback<AppContextValue["applyRange"]>((next) => {
    setRange(next);
    setPeriod("custom");
  }, []);

  /* Аватар: локально (localStorage) + синхронизация с API (best-effort) */
  const setAvatar = useCallback(
    (dataUrl: string | null) => {
      setAvatarState(dataUrl);
      if (dataUrl) localStorage.setItem("mp-avatar", dataUrl);
      else localStorage.removeItem("mp-avatar");
      void uploadAvatar(user.id, dataUrl);
    },
    [user.id],
  );

  const value: AppContextValue = {
    user,
    avatar,
    setAvatar,
    telegramAuthed,
    period,
    setPeriod,
    range,
    applyRange,
    totals,
    weekTotals,
    series,
    weekSeries,
    kpiLive: liveCurrent !== null,
    xp,
    bonuses,
    refLinks,
    addManualEntry,
    claimBonus,
    addRefLink,
    toast,
    notify,
    dismissToast,
    theme,
    toggleTheme,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within <AppProvider>");
  return ctx;
}
