import { useNavigate } from "react-router-dom";
import { useApp } from "@/app/store";
import { mockAchievements, mockLevels } from "@/entities/mocks";
import { getLevelInfo } from "@/shared/lib/level";
import { formatNumber } from "@/shared/lib/format";
import { cn } from "@/shared/lib/cn";
import { Badge } from "@/shared/ui/Button";
import { Card, SectionTitle } from "@/shared/ui/Card";
import { ProgressBar } from "@/shared/ui/Progress";
import { IconCheck, IconLock } from "@/shared/ui/icons";

/** Экран 4: Мой уровень — ТЗ §7 (уровень, прогресс, достижения, требования). */
export function LevelPage() {
  const navigate = useNavigate();
  const { xp } = useApp();
  const { current, next, progress, toNext } = getLevelInfo(xp);

  const requirements = next
    ? [
        { text: `Набрать ${formatNumber(next.minXp)} XP`, done: xp >= next.minXp },
        { text: `Переходы: ${formatNumber(Math.min(1000, Math.round(xp * 0.8)))} / 500`, done: xp >= 1_500 },
        { text: "Выручка 300 000 ₽", done: false },
      ]
    : [];

  return (
    <div className="animate-fade-in">
      <h1 className="text-xl font-bold text-ink">Мой уровень</h1>
      <p className="mt-0.5 text-sm text-muted">Путь развития маркетолога</p>

      {/* Текущий уровень */}
      <Card className="mt-4 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-primary/15 to-growth/15 text-3xl">
          {current.icon}
        </span>
        <p className="mt-3 text-sm font-medium text-muted">Текущий уровень</p>
        <p className="text-2xl font-bold text-ink">{current.name}</p>

        <div className="mt-4 flex items-center justify-between text-xs font-semibold text-muted">
          <span className="kpi-number text-primary">{formatNumber(xp)} XP</span>
          <span className="kpi-number">
            {next ? `${formatNumber(next.minXp)} XP` : "MAX"}
          </span>
        </div>
        <ProgressBar value={progress} gradient className="mt-1.5" />
        <p className="mt-2 text-xs text-muted">
          {next
            ? `Осталось ${formatNumber(toNext)} XP до уровня «${next.name}»`
            : "Ты на вершине! 🏆"}
        </p>

        <Badge tone="growth" className="mt-3">
          🎁 {current.bonus}
        </Badge>
      </Card>

      {/* Требования для повышения */}
      {next && (
        <>
          <SectionTitle>Что нужно для «{next.name}»</SectionTitle>
          <Card className="space-y-2.5">
            {requirements.map((req) => (
              <div key={req.text} className="flex items-center gap-3">
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                    req.done ? "bg-growth text-white" : "bg-muted/15 text-muted",
                  )}
                >
                  {req.done ? (
                    <IconCheck width={13} height={13} strokeWidth={3} />
                  ) : (
                    <IconLock width={12} height={12} />
                  )}
                </span>
                <p className={cn("text-sm", req.done ? "text-muted line-through" : "text-ink")}>
                  {req.text}
                </p>
              </div>
            ))}
          </Card>
        </>
      )}

      {/* Лестница уровней (5 уровней, ТЗ §4.1) */}
      <SectionTitle
        action={
          <button
            type="button"
            onClick={() => navigate("/rating")}
            className="flex items-center gap-1 text-xs font-bold text-primary transition-colors hover:text-primary-strong"
          >
            🏆 Рейтинг команды
          </button>
        }
      >
        Все уровни
      </SectionTitle>
      <div className="space-y-2.5">
        {mockLevels.map((level) => {
          const isCurrent = level.id === current.id;
          const isDone = xp >= (mockLevels[level.id]?.minXp ?? Infinity) && level.id < current.id;
          return (
            <Card
              key={level.id}
              className={cn(
                "flex items-center gap-3 py-3",
                isCurrent && "border-primary bg-primary/5",
              )}
            >
              <span className="text-xl">{level.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-ink">
                  {level.id}. {level.name}
                  {isCurrent && (
                    <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-white">
                      ТЫ
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-muted">{level.bonus}</p>
              </div>
              <div className="text-right">
                <p className="kpi-number text-xs text-muted">
                  {formatNumber(level.minXp)} XP
                </p>
                {isDone && (
                  <span className="text-[10px] font-bold text-growth-strong">✓ Пройден</span>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Достижения (§4.4) */}
      <SectionTitle>Достижения</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        {mockAchievements.map((a) => (
          <Card
            key={a.id}
            className={cn(
              "py-3.5 text-center",
              !a.unlocked && "opacity-55 grayscale",
            )}
          >
            <span className="text-3xl">{a.icon}</span>
            <p className="mt-1.5 text-sm font-bold text-ink">{a.title}</p>
            <p className="text-[11px] text-muted">{a.description}</p>
            <span
              className={cn(
                "mt-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold",
                a.unlocked ? "bg-growth/10 text-growth-strong" : "bg-muted/10 text-muted",
              )}
            >
              {a.unlocked ? "Получено 🔓" : "Закрыто 🔒"}
            </span>
          </Card>
        ))}
      </div>
    </div>
  );
}
