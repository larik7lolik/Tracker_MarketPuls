import { useApp } from "@/app/store";
import { formatCurrency, formatNumber } from "@/shared/lib/format";
import { cn } from "@/shared/lib/cn";
import { Badge, Button } from "@/shared/ui/Button";
import { Card, SectionTitle } from "@/shared/ui/Card";
import { IconCheck, IconLock, IconWallet } from "@/shared/ui/icons";
import type { Bonus } from "@/entities/types";

const statusView: Record<Bonus["status"], { label: string; className: string }> = {
  available: { label: "Доступно", className: "bg-growth/10 text-growth-strong" },
  paid: { label: "Выплачено", className: "bg-muted/10 text-muted" },
  blocked: { label: "Заблокировано", className: "bg-warning/15 text-warning" },
};

/** Экран 3: Бонусы — ТЗ §7 (баланс, история, условия). */
export function BonusesPage() {
  const { bonuses, claimBonus } = useApp();

  const available = bonuses
    .filter((b) => b.status === "available")
    .reduce((sum, b) => sum + b.amount, 0);
  const blocked = bonuses
    .filter((b) => b.status === "blocked")
    .reduce((sum, b) => sum + b.amount, 0);

  return (
    <div className="animate-fade-in">
      <h1 className="text-xl font-bold text-ink">Бонусы</h1>
      <p className="mt-0.5 text-sm text-muted">Заработанное — прозрачно и честно</p>

      {/* Общий баланс (крупная цифра) */}
      <Card className="mt-4 border-0 bg-gradient-to-br from-primary to-growth text-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-white/80">Общий баланс</p>
            <p className="kpi-number mt-1 text-4xl">{formatCurrency(available)}</p>
            <p className="mt-1 text-xs text-white/80">
              заблокировано: {formatCurrency(blocked)}
            </p>
          </div>
          <span className="rounded-card bg-white/15 p-3">
            <IconWallet width={28} height={28} />
          </span>
        </div>
        <Button
          className="mt-4 border border-white/30 bg-white/15 text-white hover:bg-white/25"
          disabled={available === 0}
          onClick={() => claimBonus("b1")}
        >
          Вывести бонусы
        </Button>
      </Card>

      {/* История начислений */}
      <SectionTitle>История начислений</SectionTitle>
      <div className="space-y-2.5">
        {bonuses.map((b) => {
          const view = statusView[b.status];
          const locked = b.status === "blocked";
          return (
            <Card key={b.id} className="flex items-center gap-3 py-3">
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-card",
                  locked ? "bg-warning/10 text-warning" : "bg-growth/10 text-growth-strong",
                )}
              >
                {locked ? <IconLock width={18} height={18} /> : <IconCheck width={18} height={18} strokeWidth={2.5} />}
              </span>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{b.reason}</p>
                <p className="text-xs text-muted">{b.date}</p>
              </div>

              <div className="text-right">
                <p className="kpi-number text-sm text-ink">
                  {b.amount > 0 ? "+" : ""}
                  {formatCurrency(b.amount)}
                </p>
                <span className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold", view.className)}>
                  {view.label}
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Условия получения бонусов */}
      <SectionTitle>Как получить больше</SectionTitle>
      <Card className="space-y-3">
        {[
          { icon: "🎯", text: "Выполнение плана KPI за неделю", sum: "5 000 ₽" },
          { icon: "💰", text: "10% от первой оплаты клиента", sum: "% от суммы" },
          { icon: "🔥", text: "Бонус за активность — 7 дней подряд", sum: "1 200 ₽" },
          { icon: "📈", text: "5% от повторных продаж (6 месяцев)", sum: "% от суммы" },
        ].map((rule) => (
          <div key={rule.text} className="flex items-center gap-3">
            <span className="text-lg">{rule.icon}</span>
            <p className="flex-1 text-sm text-ink">{rule.text}</p>
            <Badge tone="growth">{rule.sum}</Badge>
          </div>
        ))}
      </Card>

      <p className="mt-4 text-center text-xs text-muted">
        Всего начислено за всё время:{" "}
        <span className="kpi-number text-ink">
          {formatCurrency(bonuses.reduce((s, b) => s + b.amount, 0))}
        </span>{" "}
        · {formatNumber(bonuses.length)} операций
      </p>
    </div>
  );
}
