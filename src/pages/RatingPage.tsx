import { useEffect, useState } from "react";
import { useApp } from "@/app/store";
import { mockRating } from "@/entities/mocks";
import { fetchRating } from "@/shared/api/client";
import { formatCurrency, formatNumber } from "@/shared/lib/format";
import { cn } from "@/shared/lib/cn";
import { Badge } from "@/shared/ui/Button";
import { Card, SectionTitle } from "@/shared/ui/Card";
import { IconChevronRight } from "@/shared/ui/icons";
import type { RatingEntry, RatingPeriod } from "@/entities/types";

const periods: Array<{ value: RatingPeriod; label: string }> = [
  { value: "week", label: "Неделя" },
  { value: "month", label: "Месяц" },
];

const podium: Array<{ place: number; medal: string; ring: string }> = [
  { place: 1, medal: "🥇", ring: "border-warning" },
  { place: 2, medal: "🥈", ring: "border-muted/40" },
  { place: 3, medal: "🥉", ring: "border-warning/60" },
];

function initialsOf(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Экран 6: Рейтинг — ТЗ §7 (топ маркетологов, позиция пользователя). */
export function RatingPage() {
  const { user } = useApp();
  const [period, setPeriod] = useState<RatingPeriod>("week");
  const [entries, setEntries] = useState<RatingEntry[] | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setEntries(null);

    fetchRating(period).then((apiEntries) => {
      if (cancelled) return;
      setEntries(apiEntries ?? mockRating[period]);
      setLive(apiEntries !== null);
    });

    return () => {
      cancelled = true;
    };
  }, [period]);

  const myRank = entries?.find((e) => e.telegramId === user.id)?.rank;
  const top3 = entries?.slice(0, 3) ?? [];
  const rest = entries?.slice(3) ?? [];

  return (
    <div className="animate-fade-in">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink">Рейтинг команды</h1>
          <p className="mt-0.5 text-sm text-muted">Кто задаёт пульс маркетинга</p>
        </div>
        <Badge tone={live ? "growth" : "muted"}>
          {live ? "● live с сервера" : "демо-данные"}
        </Badge>
      </div>

      {/* Фильтр периода */}
      <div className="mt-4 flex gap-2">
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

      {/* Твоя позиция */}
      <Card className="mt-3 flex items-center justify-between border-primary/40 bg-primary/5">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-card bg-primary text-lg font-extrabold text-white">
            {myRank ?? "—"}
          </span>
          <div>
            <p className="text-sm font-bold text-ink">Твоя позиция</p>
            <p className="text-xs text-muted">
              {myRank ? `#${myRank} из ${entries?.length ?? 10} маркетологов` : "Загрузка…"}
            </p>
          </div>
        </div>
        <IconChevronRight className="text-muted" />
      </Card>

      {entries === null ? (
        <p className="py-16 text-center text-sm text-muted">Загрузка рейтинга…</p>
      ) : (
        <>
          {/* Пьедестал топ-3 */}
          <SectionTitle>
            {period === "week" ? "Топ недели" : "Топ месяца"}
          </SectionTitle>
          <div className="grid grid-cols-3 gap-2.5">
            {top3.map((entry) => {
              const style = podium.find((p) => p.place === entry.rank) ?? podium[0];
              return (
                <Card
                  key={entry.telegramId}
                  className={cn(
                    "flex flex-col items-center py-4 text-center",
                    entry.telegramId === user.id && "border-primary",
                    style.ring,
                  )}
                >
                  <span className="text-2xl">{style.medal}</span>
                  <span className="mt-1.5 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-primary to-growth text-xs font-extrabold text-white">
                    {initialsOf(entry.name)}
                  </span>
                  <p className="mt-1.5 w-full truncate text-xs font-bold text-ink">
                    {entry.name.split(" ")[0]}
                  </p>
                  <p className="kpi-number text-sm text-primary">{formatNumber(entry.xp)}</p>
                  <p className="text-[10px] text-muted">XP</p>
                </Card>
              );
            })}
          </div>

          {/* Остальные участники */}
          <SectionTitle>Все участники</SectionTitle>
          <div className="space-y-2.5">
            {rest.map((entry) => {
              const isMe = entry.telegramId === user.id;
              return (
                <Card
                  key={entry.telegramId}
                  className={cn(
                    "flex items-center gap-3 py-3",
                    isMe && "border-primary bg-primary/5",
                  )}
                >
                  <span
                    className={cn(
                      "kpi-number w-6 text-center text-sm",
                      entry.rank <= 3 ? "text-warning" : "text-muted",
                    )}
                  >
                    {entry.rank}
                  </span>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary/80 to-growth text-[11px] font-extrabold text-white">
                    {initialsOf(entry.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {entry.name}
                      {isMe && (
                        <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[9px] font-bold text-white">
                          ТЫ
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted">{entry.position}</p>
                  </div>
                  <div className="text-right">
                    <p className="kpi-number text-sm text-ink">{formatNumber(entry.xp)} XP</p>
                    <p className="text-[11px] text-muted">{formatCurrency(entry.revenue)}</p>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <p className="mt-5 text-center text-xs text-muted">
        Обновление рейтинга: с задержкой до 1 часа (ТЗ §5.2)
      </p>
    </div>
  );
}
