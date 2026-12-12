/**
 * Хранилище KPI: агрегация webhook-событий, рейтинги, планы.
 *
 * Multi-tenant (ТЗ §10): данные изолированы по company_id
 * (заголовок X-Company-Id, по умолчанию "default").
 *
 * Данные живут в памяти; при наличии PostgreSQL дублируются в БД
 * и восстанавливаются из неё при старте (production-режим).
 */
import * as db from "./db/postgres";
import { seedUsers, type PeriodMetrics, type PrevMetrics, type SeedUser } from "./seed";

export type EventType = "click" | "payment" | "revenue";
export type FixedPeriod = "day" | "week" | "month";
export type Period = FixedPeriod | "custom";

export interface ExternalKpiEvent {
  referral_link?: string;
  telegram_id: number;
  event_type: EventType;
  amount?: number;
  timestamp?: string;
  /** Multi-tenant: компания-потребитель события */
  company_id?: string;
  metadata?: Record<string, unknown>;
}

export interface Range {
  /** epoch ms */
  from: number;
  to: number;
}

interface StoredEvent {
  telegramId: number;
  eventType: EventType;
  amount: number;
  ts: number;
  company: string;
}

export interface Plan {
  company: string;
  period: FixedPeriod;
  clicks: number;
  revenue: number;
}

const DEFAULT_COMPANY = "default";

/** Ключ: company:telegramId — изоляция между компаниями. */
const userKey = (company: string, telegramId: number): string =>
  `${company}:${telegramId}`;

const users = new Map<string, SeedUser>();
const events: StoredEvent[] = [];
const plans = new Map<string, Plan>();

for (const user of seedUsers) {
  users.set(userKey(user.company ?? DEFAULT_COMPANY, user.telegramId), {
    ...user,
    base: { ...user.base },
  });
}

/* Границы периодов: день — с 00:00, неделя — с понедельника, месяц — с 1 числа (ТЗ §2.3). */
function periodStart(period: Period, now = new Date()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (period === "day") return d.getTime();
  if (period === "month") {
    d.setDate(1);
    return d.getTime();
  }
  const weekday = d.getDay() === 0 ? 7 : d.getDay(); // Пн = 1
  d.setDate(d.getDate() - (weekday - 1));
  return d.getTime();
}

/** Начисление XP по правилам ТЗ §4.2. */
function xpFor(eventType: EventType, amount: number): number {
  if (eventType === "click") return 1;
  if (eventType === "payment") return 10 + Math.floor((amount / 1000) * 5);
  return Math.floor((amount / 1000) * 5);
}

export interface ApplyResult {
  ok: boolean;
  error?: string;
  xpGained?: number;
  xpBefore?: number;
  xpAfter?: number;
}

/** Приём события от внешней системы (webhook / ручной ввод). */
export function applyEvent(event: ExternalKpiEvent): ApplyResult {
  if (!Number.isFinite(event.telegram_id)) return { ok: false, error: "telegram_id обязателен" };
  if (!["click", "payment", "revenue"].includes(event.event_type)) {
    return { ok: false, error: "event_type: click | payment | revenue" };
  }

  const company = event.company_id ?? DEFAULT_COMPANY;
  const amount = Math.max(0, Number(event.amount ?? 0));
  const ts = event.timestamp ? Date.parse(event.timestamp) : Date.now();
  if (Number.isNaN(ts)) return { ok: false, error: "Некорректный timestamp" };

  const key = userKey(company, event.telegram_id);
  if (!users.has(key)) {
    // Новый маркетолог: создаём профиль при первом событии (ТЗ §1.1)
    const created: SeedUser = {
      telegramId: event.telegram_id,
      name: (event.metadata?.client_name as string) ?? `Маркетолог ${event.telegram_id}`,
      position: "Стажёр-маркетолог",
      referralLink: event.referral_link,
      company,
      base: emptyBase(),
      prev: emptyPrev(),
    };
    users.set(key, created);
    void db
      .upsertUser({
        telegram_id: created.telegramId,
        name: created.name,
        position: created.position,
        referral_link: created.referralLink ?? null,
        company_id: company,
      })
      .catch((err) => loggerSafe("PG upsert user", err));
  }

  /* XP до события — для определения перехода уровня (ТЗ §6.1) */
  const xpBefore = getKpi(event.telegram_id, "week", undefined, company)?.xp ?? 0;
  const xpGained = xpFor(event.event_type, amount);

  events.push({
    telegramId: event.telegram_id,
    eventType: event.event_type,
    amount,
    ts,
    company,
  });
  void db
    .insertEvent({
      telegram_id: event.telegram_id,
      event_type: event.event_type,
      amount,
      ts,
      company_id: company,
      metadata: event.metadata ?? null,
    })
    .catch((err) => loggerSafe("PG insert event", err));

  return { ok: true, xpGained, xpBefore, xpAfter: xpBefore + xpGained };
}

function loggerSafe(scope: string, err: Error): void {
  console.warn(`⚠️  ${scope}:`, err.message);
}

/* ---------- Создание пользователя админом (ТЗ §1.3) ---------- */

/** Должности по ТЗ §1.3. */
export const POSITIONS = [
  "Стажёр-маркетолог",
  "Маркетолог",
  "Старший маркетолог",
  "Ведущий маркетолог",
  "Руководитель направления",
] as const;

export interface NewUserInput {
  telegramId?: number;
  name: string;
  position?: string;
  referralLink?: string;
  company?: string;
}

const zeroMetrics = (): PeriodMetrics => ({
  clicks: 0,
  uniqueClicks: 0,
  payments: 0,
  revenue: 0,
  xp: 0,
});

const zeroPrev = (): PrevMetrics => ({ clicks: 0, payments: 0, revenue: 0 });

const emptyBase = (): SeedUser["base"] => ({
  day: zeroMetrics(),
  week: zeroMetrics(),
  month: zeroMetrics(),
});

const emptyPrev = (): SeedUser["prev"] => ({
  day: zeroPrev(),
  week: zeroPrev(),
  month: zeroPrev(),
});

export function createUser(
  input: NewUserInput,
): { ok: true; user: SeedUser } | { ok: false; error: string } {
  const name = input.name?.trim();
  if (!name) return { ok: false, error: "Имя обязательно" };
  if (name.length > 100) return { ok: false, error: "Имя до 100 символов" };

  const company = input.company ?? DEFAULT_COMPANY;
  const telegramId =
    input.telegramId && Number.isFinite(input.telegramId) && input.telegramId > 0
      ? Math.round(input.telegramId)
      : // Demo-id, если Telegram ID не указан (в проде требуем реальный)
        Math.floor(Math.random() * 900_000_000) + 100_000_000;

  const key = userKey(company, telegramId);
  if (users.has(key)) {
    return { ok: false, error: `Маркетолог с Telegram ID ${telegramId} уже существует` };
  }

  const position =
    input.position && (POSITIONS as readonly string[]).includes(input.position)
      ? input.position
      : POSITIONS[0];

  const user: SeedUser = {
    telegramId,
    name,
    position,
    referralLink: input.referralLink?.trim() || undefined,
    company,
    avatar: null,
    base: emptyBase(),
    prev: emptyPrev(),
  };

  users.set(key, user);
  void db
    .upsertUser({
      telegram_id: telegramId,
      name,
      position,
      referral_link: user.referralLink ?? null,
      company_id: company,
    })
    .catch((err) => loggerSafe("PG insert user", err));

  return { ok: true, user };
}

/** Удаление маркетолога админом: из команды + его KPI-события. */
export function deleteUser(
  telegramId: number,
  company: string = DEFAULT_COMPANY,
): SeedUser | null {
  const key = userKey(company, telegramId);
  const user = users.get(key);
  if (!user) return null;

  users.delete(key);
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.telegramId === telegramId && e.company === company) events.splice(i, 1);
  }
  void db
    .deleteUser(telegramId, company)
    .catch((err) => loggerSafe("PG delete user", err));

  return user;
}

/* ---------- Планы KPI (админ-панель, ТЗ §10 «настраивается админом») ---------- */
export function setPlan(plan: Omit<Plan, "company"> & { company?: string }): Plan {
  const full: Plan = { company: plan.company ?? DEFAULT_COMPANY, ...plan };
  plans.set(`${full.company}:${full.period}`, full);
  void db.upsertPlan(full).catch((err) => loggerSafe("PG upsert plan", err));
  return full;
}

export function getPlans(company: string = DEFAULT_COMPANY): Plan[] {
  return (["day", "week", "month"] as FixedPeriod[])
    .map((period) => plans.get(`${company}:${period}`))
    .filter((p): p is Plan => Boolean(p));
}

/* ---------- Восстановление из PostgreSQL ---------- */

export function restoreState(
  eventRows: db.StoredEventRow[],
  userRows: db.StoredUserRow[],
  planRows: db.StoredPlanRow[] = [],
): void {
  for (const row of userRows) {
    const company = row.company_id ?? DEFAULT_COMPANY;
    const key = userKey(company, row.telegram_id);
    if (users.has(key)) continue;
    users.set(key, {
      telegramId: row.telegram_id,
      name: row.name,
      position: row.position,
      referralLink: row.referral_link ?? undefined,
      company,
      avatar: row.avatar ?? null,
      base: {
        day: zeroMetrics(),
        week: zeroMetrics(),
        month: zeroMetrics(),
      },
      prev: emptyPrev(),
    });
  }

  for (const row of eventRows) {
    events.push({
      telegramId: row.telegram_id,
      eventType: row.event_type,
      amount: Number(row.amount),
      ts: row.ts,
      company: row.company_id ?? DEFAULT_COMPANY,
    });
  }

  for (const row of planRows) {
    plans.set(`${row.company_id}:${row.period}`, {
      company: row.company_id,
      period: row.period,
      clicks: row.clicks,
      revenue: row.revenue,
    });
  }

  if (eventRows.length || userRows.length || planRows.length) {
    console.log(
      `🐘 Восстановлено из PostgreSQL: ${eventRows.length} событий, ${userRows.length} профилей, ${planRows.length} планов`,
    );
  }
}

/** Снимок состояния — для ежедневных бэкапов (ТЗ §10). */
export function snapshot(): {
  generatedAt: string;
  users: SeedUser[];
  events: StoredEvent[];
  plans: Plan[];
} {
  return {
    generatedAt: new Date().toISOString(),
    users: [...users.values()],
    events: [...events],
    plans: [...plans.values()],
  };
}

/* ---------- KPI ---------- */

export interface KpiSeriesPoint {
  /** yyyy-mm-dd — день точки (для почасового графика — дата часа) */
  date: string;
  label: string;
  clicks: number;
  payments: number;
  revenue: number;
}

export interface KpiSnapshot {
  telegramId: number;
  company: string;
  period: Period;
  clicks: number;
  uniqueClicks: number;
  payments: number;
  revenue: number;
  conversion: number;
  avgCheck: number;
  xp: number;
  plan: Plan | null;
  /** Прошлый период — для сравнения «к прошлому» (ТЗ §4.2) */
  prev: { clicks: number; uniqueClicks: number; payments: number; revenue: number };
  /** Динамика внутри периода — график экрана KPI */
  series: KpiSeriesPoint[];
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

/* Формы распределения базовых (seed) показателей по точкам графика:
   реальные события всегда попадают в свою фактическую точку,
   а база распределяется пропорционально «типичному» дню/часу. */
const HOUR_SHAPE = [2, 1, 1, 1, 1, 1, 2, 4, 8, 12, 14, 13, 12, 14, 16, 17, 18, 19, 20, 18, 15, 10, 6, 3];
const WEEKDAY_SHAPE = [168, 192, 147, 213, 226, 154, 148];
const MONTH_WEEK_SHAPE = [1_086, 1_242, 1_318, 1_174];

type Bucketing =
  | { kind: "hour"; count: number; start: number }
  | { kind: "weekday"; count: number; start: number }
  | { kind: "day"; count: number; start: number }
  | { kind: "week"; count: number; start: number };

/** Делит total по весам так, чтобы сумма частей равнялась total (наибольшие остатки). */
function distribute(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || sum <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / sum);
  const parts = exact.map((v) => Math.floor(v));
  let rest = total - parts.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; rest > 0 && order.length > 0; k = (k + 1) % order.length) {
    parts[order[k].i] += 1;
    rest -= 1;
  }
  return parts;
}

function isoDate(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function weekdayIndex(ts: number): number {
  const w = new Date(ts).getDay();
  return w === 0 ? 6 : w - 1;
}

function bucketLabel(b: Bucketing, i: number): string {
  if (b.kind === "hour") return `${String(i).padStart(2, "0")}:00`;
  if (b.kind === "weekday") return WEEKDAYS[i] ?? "";
  if (b.kind === "week") return `${i + 1} нед`;
  const d = new Date(b.start + i * DAY_MS);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function bucketWeights(b: Bucketing): number[] {
  if (b.kind === "hour") return HOUR_SHAPE.slice(0, b.count);
  if (b.kind === "weekday") return WEEKDAY_SHAPE.slice(0, b.count);
  if (b.kind === "week") {
    return Array.from({ length: b.count }, (_, i) => MONTH_WEEK_SHAPE[Math.min(i, MONTH_WEEK_SHAPE.length - 1)]);
  }
  return Array.from({ length: b.count }, (_, i) => WEEKDAY_SHAPE[weekdayIndex(b.start + i * DAY_MS)]);
}

function bucketIndex(b: Bucketing, ts: number): number {
  const step = b.kind === "hour" ? HOUR_MS : b.kind === "week" ? 7 * DAY_MS : DAY_MS;
  const raw = Math.floor((ts - b.start) / step);
  return Math.min(b.count - 1, Math.max(0, raw));
}

/** Итоги маркетолога: база + события за период (или произвольный диапазон). */
export function getKpi(
  telegramId: number,
  period: Period,
  range?: Range,
  company: string = DEFAULT_COMPANY,
): KpiSnapshot | null {
  const user = users.get(userKey(company, telegramId));
  if (!user) return null;

  const now = Date.now();
  let base: PeriodMetrics;
  let prevBase: PrevMetrics;
  let from: number;
  let to = Number.POSITIVE_INFINITY;
  let prevFrom: number;
  let prevTo: number;
  let buckets: Bucketing;
  let fixedPeriod: FixedPeriod;

  if (period === "custom" && range) {
    /* Произвольный период: база пропорционально дням (month-база / 30).
       range.to — конец дня, поэтому сутки = разница + 1мс. */
    const days = Math.max(1, Math.round((range.to - range.from + 1) / DAY_MS));
    const factor = days / 30;
    const scale = (m: PeriodMetrics): PeriodMetrics => ({
      clicks: Math.round(m.clicks * factor),
      uniqueClicks: Math.round(m.uniqueClicks * factor),
      payments: Math.round(m.payments * factor),
      revenue: Math.round(m.revenue * factor),
      xp: Math.round(m.xp * factor),
    });
    const scalePrev = (m: PrevMetrics): PrevMetrics => ({
      clicks: Math.round(m.clicks * factor),
      payments: Math.round(m.payments * factor),
      revenue: Math.round(m.revenue * factor),
    });
    base = scale(user.base.month);
    prevBase = scalePrev(user.prev.month);
    from = range.from;
    to = range.to;
    const len = range.to - range.from + 1;
    prevFrom = range.from - len;
    prevTo = range.from - 1;
    buckets = { kind: "day", count: days, start: range.from };
    fixedPeriod = "week";
  } else {
    fixedPeriod = period === "custom" ? "week" : period;
    base = user.base[fixedPeriod];
    prevBase = user.prev[fixedPeriod];
    from = periodStart(fixedPeriod);

    if (fixedPeriod === "day") {
      const hours = Math.max(1, Math.min(24, Math.floor((now - from) / HOUR_MS) + 1));
      buckets = { kind: "hour", count: hours, start: from };
      prevFrom = from - DAY_MS;
      prevTo = from - 1;
    } else if (fixedPeriod === "week") {
      const days = Math.max(1, Math.min(7, Math.floor((now - from) / DAY_MS) + 1));
      buckets = { kind: "weekday", count: days, start: from };
      prevFrom = from - 7 * DAY_MS;
      prevTo = from - 1;
    } else {
      const cursor = new Date(from);
      cursor.setHours(0, 0, 0, 0);
      const monthDays = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
      const days = Math.max(1, Math.min(monthDays, Math.floor((now - from) / DAY_MS) + 1));
      buckets = { kind: "week", count: Math.ceil(days / 7), start: from };
      cursor.setDate(1);
      cursor.setMonth(cursor.getMonth() - 1);
      prevFrom = cursor.getTime();
      prevTo = from - 1;
    }
  }

  /* Текущее окно: база + события (сумма series всегда равна итогам) */
  const weights = bucketWeights(buckets);
  const baseClicks = distribute(base.clicks, weights);
  const basePayments = distribute(base.payments, weights);
  const baseRevenue = distribute(base.revenue, weights);
  const evClicks = new Array<number>(buckets.count).fill(0);
  const evPayments = new Array<number>(buckets.count).fill(0);
  const evRevenue = new Array<number>(buckets.count).fill(0);

  let clicks = base.clicks;
  let payments = base.payments;
  let revenue = base.revenue;
  let xp = base.xp;

  for (const e of events) {
    if (e.telegramId !== telegramId || e.company !== company) continue;
    if (e.ts < from || e.ts > to) continue;
    const idx = bucketIndex(buckets, e.ts);
    if (e.eventType === "click") {
      clicks += 1;
      evClicks[idx] += 1;
    }
    if (e.eventType === "payment") {
      payments += 1;
      revenue += e.amount;
      evPayments[idx] += 1;
      evRevenue[idx] += e.amount;
    }
    if (e.eventType === "revenue") {
      revenue += e.amount;
      evRevenue[idx] += e.amount;
    }
    xp += xpFor(e.eventType, e.amount);
  }

  /* Прошлое окно — для Δ% */
  let prevClicks = prevBase.clicks;
  let prevPayments = prevBase.payments;
  let prevRevenue = prevBase.revenue;
  for (const e of events) {
    if (e.telegramId !== telegramId || e.company !== company) continue;
    if (e.ts < prevFrom || e.ts > prevTo) continue;
    if (e.eventType === "click") prevClicks += 1;
    if (e.eventType === "payment") {
      prevPayments += 1;
      prevRevenue += e.amount;
    }
    if (e.eventType === "revenue") prevRevenue += e.amount;
  }

  const series: KpiSeriesPoint[] = Array.from({ length: buckets.count }, (_, i) => ({
    date: isoDate(buckets.start + (buckets.kind === "hour" ? i * HOUR_MS : buckets.kind === "week" ? i * 7 * DAY_MS : i * DAY_MS)),
    label: bucketLabel(buckets, i),
    clicks: baseClicks[i] + evClicks[i],
    payments: basePayments[i] + evPayments[i],
    revenue: baseRevenue[i] + evRevenue[i],
  }));

  return {
    telegramId,
    company,
    period,
    clicks,
    uniqueClicks: Math.round(clicks * 0.78),
    payments,
    revenue,
    conversion: clicks > 0 ? (payments / clicks) * 100 : 0,
    avgCheck: payments > 0 ? revenue / payments : 0,
    xp,
    plan: plans.get(`${company}:${fixedPeriod}`) ?? null,
    prev: {
      clicks: prevClicks,
      uniqueClicks: Math.round(prevClicks * 0.78),
      payments: prevPayments,
      revenue: prevRevenue,
    },
    series,
  };
}

/* ---------- Рейтинг ---------- */

export interface RatingRow {
  rank: number;
  telegramId: number;
  name: string;
  position: string;
  xp: number;
  revenue: number;
  clicks: number;
}

/** Рейтинг компании за период (ТЗ: экран «Рейтинг», позиция пользователя). */
export function getRating(period: Period, company: string = DEFAULT_COMPANY): RatingRow[] {
  const effective: Period = period === "custom" ? "week" : period;
  const rows: RatingRow[] = [];

  for (const user of users.values()) {
    if ((user.company ?? DEFAULT_COMPANY) !== company) continue;
    const snapshot = getKpi(user.telegramId, effective, undefined, company);
    if (!snapshot) continue;
    rows.push({
      rank: 0,
      telegramId: user.telegramId,
      name: user.name,
      position: user.position,
      xp: snapshot.xp,
      revenue: snapshot.revenue,
      clicks: snapshot.clicks,
    });
  }

  rows.sort((a, b) => b.xp - a.xp || b.revenue - a.revenue);
  rows.forEach((row, i) => (row.rank = i + 1));
  return rows;
}

export function getUser(
  telegramId: number,
  company: string = DEFAULT_COMPANY,
): SeedUser | undefined {
  return users.get(userKey(company, telegramId));
}

/** Сохранить/удалить аватар (ТЗ §1.2: «Аватар из Telegram» + загрузка). */
export function setAvatar(
  telegramId: number,
  company: string,
  avatar: string | null,
): boolean {
  const user = users.get(userKey(company, telegramId));
  if (!user) return false;
  user.avatar = avatar;
  void db
    .updateAvatar(telegramId, company, avatar)
    .catch((err) => loggerSafe("PG update avatar", err));
  return true;
}

export function stats(): { users: number; events: number; companies: number } {
  const companies = new Set([...users.values()].map((u) => u.company ?? DEFAULT_COMPANY));
  return { users: users.size, events: events.length, companies: companies.size };
}
