/** Работа с датами для произвольных периодов (ТЗ §2.3). */

/** Локальная дата → ISO "yyyy-mm-dd" (без сдвига UTC). */
export function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** ISO "yyyy-mm-dd" → локальная дата (полночь). */
export function parseIso(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDaysIso(value: string, days: number): string {
  const date = parseIso(value);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

/** Количество дней в диапазоне (включительно). */
export function daysBetween(from: string, to: string): number {
  const ms = parseIso(to).getTime() - parseIso(from).getTime();
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

export function todayIso(): string {
  return isoDate(new Date());
}

export function daysAgoIso(days: number): string {
  return addDaysIso(todayIso(), -days);
}

/** "2026-12-05" → "05.12" */
export function shortRu(value: string): string {
  const [, m, d] = value.split("-");
  return `${d}.${m}`;
}
