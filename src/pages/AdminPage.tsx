import { useEffect, useState } from "react";
import { useApp } from "@/app/store";
import { AddUserModal } from "@/features/admin/AddUserModal";
import { mockRating } from "@/entities/mocks";
import { deleteTeamUser, fetchHealth, fetchPlans, fetchTeam, savePlan } from "@/shared/api/client";
import { formatCurrency, formatNumber } from "@/shared/lib/format";
import { cn } from "@/shared/lib/cn";
import { haptic } from "@/shared/api/telegram";
import { Badge, Button } from "@/shared/ui/Button";
import { Card, SectionTitle } from "@/shared/ui/Card";
import { IconPlus, IconTrash } from "@/shared/ui/icons";
import type { FixedPeriod, KpiPlan, RatingEntry } from "@/entities/types";

const periods: Array<{ value: FixedPeriod; label: string }> = [
  { value: "day", label: "Сегодня" },
  { value: "week", label: "Неделя" },
  { value: "month", label: "Месяц" },
];

/** Админ-панель: планы KPI команды и её показатели (ТЗ §4, §10). */
export function AdminPage() {
  const { notify } = useApp();

  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [team, setTeam] = useState<RatingEntry[] | null>(null);
  const [live, setLive] = useState(false);
  const [plans, setPlans] = useState<KpiPlan[]>([]);
  const [period, setPeriod] = useState<FixedPeriod>("week");
  const [clicks, setClicks] = useState("");
  const [revenue, setRevenue] = useState("");
  const [saving, setSaving] = useState(false);
  const [showAddUser, setShowAddUser] = useState(false);
  const [refresh, setRefresh] = useState(0);
  /** Telegram ID, которому показано подтверждение удаления (2 касания). */
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  /* Статус API */
  useEffect(() => {
    let cancelled = false;
    fetchHealth().then((ok) => !cancelled && setApiOnline(ok));
    return () => {
      cancelled = true;
    };
  }, []);

  /* KPI команды */
  useEffect(() => {
    let cancelled = false;
    setTeam(null);
    setConfirmDeleteId(null);
    fetchTeam(period).then((entries) => {
      if (cancelled) return;
      setTeam(entries ?? mockRating[period === "day" ? "week" : period]);
      setLive(entries !== null);
    });
    return () => {
      cancelled = true;
    };
  }, [period, refresh]);

  /* Планы */
  useEffect(() => {
    let cancelled = false;
    fetchPlans().then((fetched) => {
      if (!cancelled && fetched) setPlans(fetched);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /* Подстановка текущего плана выбранного периода в форму */
  useEffect(() => {
    const current = plans.find((p) => p.period === period);
    setClicks(current ? String(current.clicks) : "");
    setRevenue(current ? String(current.revenue) : "");
  }, [plans, period]);

  const submit = async () => {
    const clicksValue = Number(clicks);
    const revenueValue = Number(revenue);
    if (!Number.isFinite(clicksValue) || !Number.isFinite(revenueValue)) {
      notify("⚠️ Введи числовые значения плана", "info");
      return;
    }

    setSaving(true);
    const ok = await savePlan({
      period,
      clicks: Math.max(0, Math.round(clicksValue)),
      revenue: Math.max(0, Math.round(revenueValue)),
    });
    setSaving(false);

    if (ok) {
      haptic("success");
      notify(`✅ План на «${periods.find((p) => p.value === period)?.label}» обновлён!`);
      const refreshed = await fetchPlans();
      if (refreshed) setPlans(refreshed);
    } else {
      notify("❌ Не удалось сохранить: API офлайн", "info");
    }
  };

  /* Удаление маркетолога: первое касание — подтверждение, второе — удаление */
  const handleDelete = async (member: RatingEntry) => {
    if (!live) {
      notify("⚠️ Удаление доступно только при подключённом API", "info");
      return;
    }
    if (confirmDeleteId !== member.telegramId) {
      setConfirmDeleteId(member.telegramId);
      haptic("warning");
      return;
    }

    setDeleting(true);
    const ok = await deleteTeamUser(member.telegramId);
    setDeleting(false);
    setConfirmDeleteId(null);

    if (ok) {
      haptic("success");
      notify(`🗑️ ${member.name} удалён из команды`);
      setRefresh((r) => r + 1);
    } else {
      notify("❌ Не удалось удалить: API офлайн", "info");
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink">Админ-панель</h1>
          <p className="mt-0.5 text-sm text-muted">Планы KPI и показатели команды</p>
        </div>
        <Badge tone={apiOnline ? "growth" : apiOnline === null ? "muted" : "warning"}>
          {apiOnline === null ? "…" : apiOnline ? "online" : "offline"}
        </Badge>
      </div>

      {apiOnline === false && (
        <Card className="mt-4 border-warning/40 bg-warning/5">
          <p className="text-sm text-ink">
            ⚠️ API-сервер офлайн (<code className="text-xs">npm run server</code>).
            Просмотр возможен на демо-данных, сохранение планов — после запуска сервера.
          </p>
        </Card>
      )}

      {/* Установка плана */}
      <SectionTitle>План на период</SectionTitle>
      <div className="flex gap-2">
        {periods.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => setPeriod(p.value)}
            className={cn(
              "flex-1 rounded-card border px-3 py-2.5 text-sm font-semibold transition-all duration-200",
              period === p.value
                ? "border-primary bg-primary text-white shadow-soft"
                : "border-border bg-card text-muted hover:border-primary hover:text-primary",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <Card className="mt-3 space-y-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            План переходов
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={clicks}
            onChange={(e) => setClicks(e.target.value)}
            placeholder="1500"
            className="kpi-number w-full rounded-card border border-border bg-background px-3.5 py-2.5 text-lg text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-primary"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            План выручки, ₽
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={revenue}
            onChange={(e) => setRevenue(e.target.value)}
            placeholder="250000"
            className="kpi-number w-full rounded-card border border-border bg-background px-3.5 py-2.5 text-lg text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-primary"
          />
        </label>
        <Button
          block
          onClick={submit}
          disabled={saving || apiOnline === false}
        >
          {saving ? "Сохраняем…" : "Сохранить план"}
        </Button>
      </Card>

      {/* Действующие планы */}
      {plans.length > 0 && (
        <>
          <SectionTitle>Действующие планы</SectionTitle>
          <div className="grid grid-cols-3 gap-2.5">
            {plans.map((plan) => (
              <Card key={plan.period} className="py-3 text-center">
                <p className="text-[11px] font-semibold uppercase text-muted">
                  {periods.find((p) => p.value === plan.period)?.label}
                </p>
                <p className="kpi-number mt-1 text-sm text-primary">
                  {formatNumber(plan.clicks)}
                </p>
                <p className="text-[10px] text-muted">переходов</p>
                <p className="kpi-number mt-1 text-xs text-growth-strong">
                  {formatCurrency(plan.revenue)}
                </p>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* KPI команды */}
      <SectionTitle
        action={
          <div className="flex items-center gap-2">
            <Badge tone={live ? "growth" : "muted"}>{live ? "● live" : "демо"}</Badge>
            <button
              type="button"
              onClick={() => setShowAddUser(true)}
              className="flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-primary-strong active:scale-95"
            >
              <IconPlus width={12} height={12} strokeWidth={3} /> Добавить
            </button>
          </div>
        }
      >
        Команда
      </SectionTitle>

      {team === null ? (
        <p className="py-10 text-center text-sm text-muted">Загрузка…</p>
      ) : (
        <div className="space-y-2.5">
          {team.map((member) => (
            <Card key={member.telegramId} className="flex items-center gap-3 py-3">
              <span className="kpi-number w-6 text-center text-sm text-muted">
                {member.rank}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{member.name}</p>
                <p className="truncate text-xs text-muted">{member.position}</p>
              </div>
              <div className="text-right">
                <p className="kpi-number text-sm text-ink">
                  {formatNumber(member.clicks)} пер.
                </p>
                <p className="text-[11px] text-muted">
                  {formatCurrency(member.revenue)} · {formatNumber(member.xp)} XP
                </p>
              </div>
              <button
                type="button"
                aria-label={
                  confirmDeleteId === member.telegramId
                    ? "Подтвердить удаление"
                    : "Удалить из команды"
                }
                title="Удалить из команды"
                disabled={deleting}
                onClick={() => void handleDelete(member)}
                className={cn(
                  "shrink-0 rounded-full p-2 transition-colors active:scale-90 disabled:opacity-50",
                  confirmDeleteId === member.telegramId
                    ? "bg-danger text-white"
                    : "text-muted hover:text-danger",
                )}
              >
                <IconTrash width={15} height={15} />
              </button>
            </Card>
          ))}
          {team.length === 0 && (
            <p className="py-8 text-center text-sm text-muted">В команде пока никого нет</p>
          )}
        </div>
      )}

      <p className="mt-5 text-center text-xs text-muted">
        Multi-tenant: компания «default» · планы хранятся в PostgreSQL/in-memory
      </p>

      <AddUserModal
        open={showAddUser}
        onClose={() => setShowAddUser(false)}
        onCreated={() => {
          notify("👋 Маркетолог добавлен в команду! Приветственное сообщение отправлено.");
          setRefresh((r) => r + 1);
        }}
      />
    </div>
  );
}
