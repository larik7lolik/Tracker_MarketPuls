import { useEffect, useState } from "react";
import { useApp } from "@/app/store";
import { formatCurrency, formatDelta, formatNumber, formatPercent, formatSignedPercent } from "@/shared/lib/format";
import { shortRu } from "@/shared/lib/date";
import { cn } from "@/shared/lib/cn";
import { Badge, Button } from "@/shared/ui/Button";
import { Card, SectionTitle } from "@/shared/ui/Card";
import { ProgressBar } from "@/shared/ui/Progress";
import { IconArrowDown, IconArrowUp } from "@/shared/ui/icons";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { KpiPeriod } from "@/entities/types";

const periods: Array<{ value: KpiPeriod; label: string }> = [
  { value: "day", label: "Сегодня" },
  { value: "week", label: "Неделя" },
  { value: "month", label: "Месяц" },
  { value: "custom", label: "Период" },
];

function Delta({ value }: { value: number }) {
  const up = value >= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-bold",
        up ? "text-growth-strong" : "text-danger",
      )}
    >
      {up ? (
        <IconArrowUp width={12} height={12} strokeWidth={3} />
      ) : (
        <IconArrowDown width={12} height={12} strokeWidth={3} />
      )}
      {formatSignedPercent(value, 0)}
    </span>
  );
}

/** Экран 2: KPI подробно — ТЗ §7 (детальная статистика, фильтры, сравнение с планом). */
export function KpiPage() {
  const { period, setPeriod, range, applyRange, totals, series, kpiLive } = useApp();

  /* Черновик диапазона дат для произвольного периода (ТЗ §2.3) */
  const [draftFrom, setDraftFrom] = useState(range.from);
  const [draftTo, setDraftTo] = useState(range.to);
  const [showRange, setShowRange] = useState(false);

  useEffect(() => {
    setDraftFrom(range.from);
    setDraftTo(range.to);
  }, [range]);

  const conversion = (totals.payments / Math.max(totals.clicks, 1)) * 100;
  const prevConversion =
    (totals.prev.payments / Math.max(totals.prev.clicks, 1)) * 100;
  const avgCheck = totals.revenue / Math.max(totals.payments, 1);
  const prevAvgCheck = totals.prev.revenue / Math.max(totals.prev.payments, 1);

  const metrics = [
    { label: "Переходы", value: formatNumber(totals.clicks), delta: formatDelta(totals.clicks, totals.prev.clicks) },
    { label: "Уникальные", value: formatNumber(totals.uniqueClicks), delta: formatDelta(totals.uniqueClicks, Math.round(totals.prev.clicks * 0.78)) },
    { label: "Оплаты", value: formatNumber(totals.payments), delta: formatDelta(totals.payments, totals.prev.payments) },
    { label: "Средний чек", value: formatCurrency(avgCheck), delta: formatDelta(avgCheck, prevAvgCheck) },
    { label: "Выручка", value: formatCurrency(totals.revenue), delta: formatDelta(totals.revenue, totals.prev.revenue) },
    { label: "Конверсия", value: formatPercent(conversion), delta: conversion - prevConversion },
  ];

  const planClicks = (totals.clicks / totals.plan.clicks) * 100;
  const planRevenue = (totals.revenue / totals.plan.revenue) * 100;

  return (
    <div className="animate-fade-in">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-ink">KPI подробно</h1>
          <p className="mt-0.5 text-sm text-muted">Все показатели и сравнение с планом</p>
        </div>
        <Badge tone={kpiLive ? "growth" : "muted"} className="mt-1 shrink-0">
          {kpiLive ? "● live с сервера" : "демо-данные"}
        </Badge>
      </div>

      {/* Фильтры по периодам (ТЗ §2.3) */}
      <div className="mt-4 flex gap-2">
        {periods.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => {
              if (p.value === "custom") {
                setShowRange((v) => !v);
              } else {
                setShowRange(false);
                setPeriod(p.value);
              }
            }}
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

      {/* Выбор произвольного периода дат */}
      {(showRange || period === "custom") && (
        <Card className="animate-fade-in mt-3 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Произвольный период
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs text-muted">С</span>
              <input
                type="date"
                value={draftFrom}
                max={draftTo}
                onChange={(e) => setDraftFrom(e.target.value)}
                className="w-full rounded-card border border-border bg-background px-3 py-2.5 text-sm text-ink outline-none transition-colors focus:border-primary"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-muted">По</span>
              <input
                type="date"
                value={draftTo}
                min={draftFrom}
                onChange={(e) => setDraftTo(e.target.value)}
                className="w-full rounded-card border border-border bg-background px-3 py-2.5 text-sm text-ink outline-none transition-colors focus:border-primary"
              />
            </label>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              block
              onClick={() => {
                setDraftFrom(range.from);
                setDraftTo(range.to);
                setShowRange(false);
                if (period === "custom") setPeriod("week");
              }}
            >
              Отмена
            </Button>
            <Button
              block
              disabled={draftFrom > draftTo}
              onClick={() => {
                applyRange({ from: draftFrom, to: draftTo });
                setShowRange(false);
              }}
            >
              Показать
            </Button>
          </div>
        </Card>
      )}

      {/* Детальная статистика */}
      <SectionTitle>Показатели</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        {metrics.map((m) => (
          <Card key={m.label}>
            <p className="text-xs font-medium text-muted">{m.label}</p>
            <p className="kpi-number mt-1 truncate text-xl text-ink">{m.value}</p>
            <div className="mt-1.5">
              <Delta value={m.delta} />
              <span className="ml-1.5 text-[11px] text-muted">к прошлому</span>
            </div>
          </Card>
        ))}
      </div>

      {/* График */}
      <SectionTitle
        action={
          <Badge tone="muted">
            {period === "custom"
              ? `${shortRu(range.from)} — ${shortRu(range.to)}`
              : (periods.find((p) => p.value === period)?.label ?? "")}
          </Badge>
        }
      >
        Динамика
      </SectionTitle>      <Card className="h-56 p-2 pt-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="barFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#10B981" />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-border" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: "#6B7280" }}
              axisLine={false}
              tickLine={false}
              interval={Math.max(0, Math.ceil(series.length / 7) - 1)}
            />
            <YAxis tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} width={44} />
            <Tooltip
              cursor={{ fill: "rgba(37,99,235,0.08)" }}
              contentStyle={{
                borderRadius: 12,
                border: "1px solid #E5E7EB",
                fontSize: 12,
                fontFamily: "Inter, sans-serif",
              }}
              formatter={(value: number) => [`${formatNumber(value)} переходов`, "Переходы"]}
            />
            <Bar dataKey="clicks" fill="url(#barFill)" radius={[6, 6, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      {/* Сравнение с планом */}
      <SectionTitle>Выполнение плана</SectionTitle>
      <Card className="space-y-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <span className="font-medium text-ink">Переходы</span>
            <span className="text-muted">
              <span className="kpi-number text-ink">{formatNumber(totals.clicks)}</span> / {formatNumber(totals.plan.clicks)}
            </span>
          </div>
          <ProgressBar value={planClicks} gradient />
          <p className="mt-1 text-right text-xs font-bold text-growth-strong">
            {formatPercent(planClicks, 0)}
          </p>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <span className="font-medium text-ink">Выручка</span>
            <span className="text-muted">
              <span className="kpi-number text-ink">{formatCurrency(totals.revenue)}</span> / {formatCurrency(totals.plan.revenue)}
            </span>
          </div>
          <ProgressBar value={planRevenue} gradient />
          <p className="mt-1 text-right text-xs font-bold text-growth-strong">
            {formatPercent(planRevenue, 0)}
          </p>
        </div>
      </Card>
    </div>
  );
}
