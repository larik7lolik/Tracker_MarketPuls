import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "@/app/store";
import { ManualKpiModal } from "@/features/manual-input/ManualKpiModal";
import { getLevelInfo } from "@/shared/lib/level";
import {
  formatCurrency,
  formatDelta,
  formatNumber,
  formatSignedPercent,
} from "@/shared/lib/format";
import { Badge, Button } from "@/shared/ui/Button";
import { Card, SectionTitle } from "@/shared/ui/Card";
import { ProgressBar } from "@/shared/ui/Progress";
import {
  IconArrowDown,
  IconArrowUp,
  IconChevronRight,
  IconLink,
  IconPlus,
  IconWallet,
} from "@/shared/ui/icons";

/** Экран 1: Главная (Дашборд) — ТЗ §7. */
export function DashboardPage() {
  const navigate = useNavigate();
  const { user, weekTotals: totals, xp, weekSeries } = useApp();
  const [modalOpen, setModalOpen] = useState(false);

  const level = getLevelInfo(xp);

  const kpiCards = [
    {
      label: "Переходы",
      value: formatNumber(totals.clicks),
      delta: formatDelta(totals.clicks, totals.prev.clicks),
      sub: `${formatNumber(totals.uniqueClicks)} уникальных`,
    },
    {
      label: "Оплаты",
      value: formatNumber(totals.payments),
      delta: formatDelta(totals.payments, totals.prev.payments),
      sub: `средний чек ${formatCurrency(totals.revenue / Math.max(totals.payments, 1))}`,
    },
    {
      label: "Выручка",
      value: formatCurrency(totals.revenue),
      delta: formatDelta(totals.revenue, totals.prev.revenue),
      sub: "за эту неделю",
    },
  ];

  const weekData = weekSeries;

  return (
    <div className="animate-fade-in space-y-1">
      {/* Приветствие с именем */}
      <div>
        <h1 className="text-xl font-bold text-ink">
          Привет, {user.firstName}! 👋
        </h1>
        <p className="mt-0.5 text-sm text-muted">
          {user.position} · вот твой пульс за неделю
        </p>
      </div>

      {/* Уровень и прогресс-бар */}
      <Card className="mt-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-card bg-primary/10 text-xl">
              {level.current.icon}
            </span>
            <div>
              <p className="text-sm font-bold text-ink">
                Уровень: {level.current.name}
              </p>
              <p className="text-xs text-muted">
                <span className="kpi-number text-primary">{formatNumber(xp)}</span> XP
                {level.next && (
                  <>
                    {" "} из <span className="kpi-number">{formatNumber(level.next.minXp)}</span> XP
                  </>
                )}
              </p>
            </div>
          </div>
          <Badge tone="primary">Lv.{level.current.id}</Badge>
        </div>

        <ProgressBar value={level.progress} gradient className="mt-3.5" />

        <p className="mt-2 text-xs text-muted">
          {level.next
            ? `До уровня «${level.next.name}» осталось ${formatNumber(level.toNext)} XP 🚀`
            : "Максимальный уровень достигнут! 🏆"}
        </p>
      </Card>

      {/* Карточки KPI */}
      <SectionTitle>Показатели за неделю</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        {kpiCards.map((card, i) => {
          const up = card.delta >= 0;
          const wide = i === 2;
          return (
            <Card
              key={card.label}
              className={wide ? "col-span-2" : undefined}
            >
              <p className="text-xs font-medium text-muted">{card.label}</p>
              <p
                className={`kpi-number mt-1 text-ink ${wide ? "text-3xl" : "text-2xl"}`}
              >
                {card.value}
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                    up ? "bg-growth/10 text-growth-strong" : "bg-danger/10 text-danger"
                  }`}
                >
                  {up ? (
                    <IconArrowUp width={11} height={11} strokeWidth={3} />
                  ) : (
                    <IconArrowDown width={11} height={11} strokeWidth={3} />
                  )}
                  {formatSignedPercent(card.delta, 0)}
                </span>
                <span className="truncate text-[11px] text-muted">{card.sub}</span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* График динамики за неделю */}
      <SectionTitle>Динамика за неделю</SectionTitle>
      <Card className="h-56 p-2 pt-4">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={weekData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="pulseFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563EB" stopOpacity={0.28} />
                <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-border" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: "#6B7280" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#6B7280" }}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <Tooltip
              cursor={{ stroke: "#2563EB", strokeDasharray: "3 3" }}
              contentStyle={{
                borderRadius: 12,
                border: "1px solid #E5E7EB",
                fontSize: 12,
                fontFamily: "Inter, sans-serif",
                boxShadow: "0 4px 16px rgba(31,41,55,0.08)",
              }}
              formatter={(value: number, name: string) => [
                name === "clicks" ? `${formatNumber(value)} переходов` : value,
                name === "clicks" ? "Переходы" : name,
              ]}
            />
            <Area
              type="monotone"
              dataKey="clicks"
              stroke="#2563EB"
              strokeWidth={2.5}
              fill="url(#pulseFill)"
              dot={{ r: 3, fill: "#10B981", strokeWidth: 0 }}
              activeDot={{ r: 5 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      {/* Быстрые действия */}
      <SectionTitle>Быстрые действия</SectionTitle>
      <div className="grid grid-cols-3 gap-3">
        <Button
          variant="secondary"
          className="h-auto flex-col gap-1.5 px-2 py-3.5 text-[11px]"
          onClick={() => setModalOpen(true)}
        >
          <IconPlus width={20} height={20} className="text-primary" />
          Внести данные
        </Button>
        <Button
          variant="secondary"
          className="h-auto flex-col gap-1.5 px-2 py-3.5 text-[11px]"
          onClick={() => navigate("/bonuses")}
        >
          <IconWallet width={20} height={20} className="text-growth-strong" />
          Мои бонусы
        </Button>
        <Button
          variant="secondary"
          className="h-auto flex-col gap-1.5 px-2 py-3.5 text-[11px]"
          onClick={() => navigate("/profile")}
        >
          <IconLink width={20} height={20} className="text-info" />
          Моя ссылка
        </Button>
      </div>

      {/* Рейтинг команды */}
      <Card
        className="mt-4 flex cursor-pointer items-center gap-3 border-warning/40 bg-warning/5 transition-colors hover:border-warning"
        onClick={() => navigate("/rating")}
        role="link"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card bg-warning/15 text-lg">
          🏆
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">Рейтинг команды</p>
          <p className="text-xs text-muted">Ты сейчас 4-й из 10 маркетологов 🔥</p>
        </div>
        <IconChevronRight className="text-muted" />
      </Card>

      {/* Мотивация (тон коммуникации брендбука) */}
      <Card className="mt-4 border-growth/30 bg-growth/5">
        <p className="text-sm font-medium text-ink">
          📊 На этой неделе твои переходы выросли на{" "}
          <span className="kpi-number text-growth-strong">
            {formatSignedPercent(
              formatDelta(totals.clicks, totals.prev.clicks),
              0,
            )}
          </span>{" "}
          — продолжай в том же темпе!
        </p>
      </Card>

      <ManualKpiModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}
