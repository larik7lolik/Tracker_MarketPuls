import { mockLevels } from "@/entities/mocks";
import type { Level } from "@/entities/types";

export interface LevelInfo {
  current: Level;
  next: Level | null;
  /** Прогресс до следующего уровня, 0–100 */
  progress: number;
  /** Очки до следующего уровня */
  toNext: number;
}

/** Определяет текущий уровень маркетолога по XP (ТЗ §4.1). */
export function getLevelInfo(xp: number): LevelInfo {
  let index = 0;
  for (let i = 0; i < mockLevels.length; i += 1) {
    if (xp >= mockLevels[i].minXp) index = i;
  }

  const current = mockLevels[index];
  const next = mockLevels[index + 1] ?? null;

  if (!next) {
    return { current, next: null, progress: 100, toNext: 0 };
  }

  const progress = ((xp - current.minXp) / (next.minXp - current.minXp)) * 100;

  return {
    current,
    next,
    progress: Math.max(0, Math.min(100, progress)),
    toNext: next.minXp - xp,
  };
}
