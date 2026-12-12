/**
 * Моковые данные для MVP (ТЗ §4, §7).
 * Заменяются на REST API во второй фазе.
 */
import type { Achievement, Bonus, KpiPeriod, KpiTotals, Level, MetricPoint, User } from "./types";

export const mockUser: User = {
  id: 884213675,
  firstName: "Алексей",
  lastName: "Смирнов",
  username: "alex_marketer",
  position: "Старший маркетолог",
  joinedAt: "2025-03-14",
};

/* ---------------- KPI: итоги по периодам ---------------- */

export interface DailyPoint {
  /** yyyy-mm-dd */
  date: string;
  /** DD.MM для подписи на графике */
  label: string;
  clicks: number;
  payments: number;
  revenue: number;
}

/** Детерминированный генератор (LCG) — стабильные данные в пределах дня. */
function makeDailySeries(days: number): DailyPoint[] {
  let seed = 20_261_211;
  const rand = () => {
    seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return seed / 4_294_967_296;
  };

  const points: DailyPoint[] = [];
  const today = new Date();

  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const trend = 1 + (days - i) / days * 0.35; // лёгкий рост
    const noise = 0.75 + rand() * 0.5;
    const clicks = Math.round(150 * trend * noise * (weekend ? 0.6 : 1));
    const conv = 0.022 + rand() * 0.014;
    const payments = Math.max(0, Math.round(clicks * conv));
    const revenue = payments * Math.round(4_200 + rand() * 3_400);

    points.push({
      date: iso,
      label: `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}`,
      clicks,
      payments,
      revenue,
    });
  }
  return points;
}

/** Последние 60 дней — база для произвольного периода (ТЗ §2.3). */
export const mockDaily: DailyPoint[] = makeDailySeries(60);

export const mockTotals: Record<Exclude<KpiPeriod, "custom">, KpiTotals> = {
  day: {
    clicks: 186,
    uniqueClicks: 142,
    payments: 6,
    revenue: 24_800,
    prev: { clicks: 152, payments: 5, revenue: 19_600 },
    plan: { clicks: 250, revenue: 30_000 },
  },
  week: {
    clicks: 1_248,
    uniqueClicks: 946,
    payments: 34,
    revenue: 186_400,
    prev: { clicks: 1_014, payments: 30, revenue: 161_500 },
    plan: { clicks: 1_500, revenue: 250_000 },
  },
  month: {
    clicks: 4_820,
    uniqueClicks: 3_610,
    payments: 138,
    revenue: 742_300,
    prev: { clicks: 4_310, payments: 121, revenue: 668_900 },
    plan: { clicks: 5_000, revenue: 800_000 },
  },
};

/* ---------------- Графики по периодам ---------------- */

export const mockSeries: Record<Exclude<KpiPeriod, "custom">, MetricPoint[]> = {
  day: [
    { label: "09:00", clicks: 14, payments: 0, revenue: 0 },
    { label: "11:00", clicks: 28, payments: 1, revenue: 3_200 },
    { label: "13:00", clicks: 22, payments: 1, revenue: 2_100 },
    { label: "15:00", clicks: 36, payments: 2, revenue: 6_400 },
    { label: "17:00", clicks: 41, payments: 1, revenue: 4_500 },
    { label: "19:00", clicks: 45, payments: 1, revenue: 8_600 },
  ],
  week: [
    { label: "Пн", clicks: 168, payments: 4, revenue: 21_400 },
    { label: "Вт", clicks: 192, payments: 5, revenue: 26_800 },
    { label: "Ср", clicks: 147, payments: 3, revenue: 18_900 },
    { label: "Чт", clicks: 213, payments: 6, revenue: 34_200 },
    { label: "Пт", clicks: 226, payments: 7, revenue: 38_600 },
    { label: "Сб", clicks: 154, payments: 5, revenue: 25_100 },
    { label: "Вс", clicks: 148, payments: 4, revenue: 21_400 },
  ],
  month: [
    { label: "1 нед", clicks: 1_086, payments: 30, revenue: 162_400 },
    { label: "2 нед", clicks: 1_242, payments: 34, revenue: 178_900 },
    { label: "3 нед", clicks: 1_318, payments: 38, revenue: 201_600 },
    { label: "4 нед", clicks: 1_174, payments: 36, revenue: 199_400 },
  ],
};

/* ---------------- Бонусы (модуль 3) ---------------- */

export const mockBonuses: Bonus[] = [
  { id: "b1", date: "10.12.2026", amount: 5_000, reason: "Выполнение плана KPI за неделю", status: "available" },
  { id: "b2", date: "08.12.2026", amount: 1_864, reason: "10% от первой оплаты клиента", status: "available" },
  { id: "b3", date: "05.12.2026", amount: 1_200, reason: "Бонус за активность — 7 дней подряд", status: "paid" },
  { id: "b4", date: "01.12.2026", amount: 10_000, reason: "Переход на уровень «Профессионал»", status: "paid" },
  { id: "b5", date: "28.11.2026", amount: 500, reason: "Приветственный бонус", status: "paid" },
  { id: "b6", date: "—", amount: 15_000, reason: "Бонус за уровень «Эксперт»", status: "blocked" },
];

/* ---------------- Уровни (модуль 4) ---------------- */

export const mockLevels: Level[] = [
  {
    id: 1,
    name: "Новичок",
    icon: "🌱",
    minXp: 0,
    bonus: "Приветственный бонус 500 ₽",
    perks: ["Базовые KPI"],
  },
  {
    id: 2,
    name: "Активный",
    icon: "⚡",
    minXp: 100,
    bonus: "+10% к проценту от продаж",
    perks: ["Расширенная аналитика"],
  },
  {
    id: 3,
    name: "Профессионал",
    icon: "🎯",
    minXp: 500,
    bonus: "Фиксированный бонус 10 000 ₽",
    perks: ["Менторство новичков"],
  },
  {
    id: 4,
    name: "Эксперт",
    icon: "💎",
    minXp: 1_500,
    bonus: "+15% к проценту, персональный менеджер",
    perks: ["Участие в стратегических проектах"],
  },
  {
    id: 5,
    name: "Лидер",
    icon: "🏆",
    minXp: 3_000,
    bonus: "Доля от прибыли команды",
    perks: ["Руководство направлением"],
  },
];

/** Текущий опыт: 1180 XP → уровень «Профессионал», до «Эксперта» 320 XP. */
export const mockXp = 1_180;

/* ---------------- Достижения (§4.4) ---------------- */

export const mockAchievements: Achievement[] = [
  { id: "a1", icon: "🚀", title: "Первые шаги", description: "Первая оплата", unlocked: true },
  { id: "a2", icon: "🔥", title: "Серия побед", description: "7 дней подряд с планом", unlocked: true },
  { id: "a3", icon: "💎", title: "Крупная рыба", description: "Оплата > 50 000 ₽", unlocked: false },
  { id: "a4", icon: "🎯", title: "Снайпер", description: "Конверсия > 30%", unlocked: false },
  { id: "a5", icon: "🏆", title: "Топ-10", description: "Войти в десятку за месяц", unlocked: false },
];

/* ---------------- Реферальные ссылки (модуль 5) ---------------- */

export const mockRefLinks = [
  { id: "r1", url: "https://example.com/?ref=alex_2026", source: "Собственный лендинг", clicks: 864 },
  { id: "r2", url: "https://getcourse.ru/course?ref=alex_mp", source: "GetCourse", clicks: 384 },
];

/* ---------------- Рейтинг команды (ТЗ §7, экран 6) ---------------- */

import type { RatingEntry, RatingPeriod } from "./types";

export const mockRating: Record<RatingPeriod, RatingEntry[]> = {
  week: [
    { telegramId: 1110001, name: "Мария Ковалёва", position: "Ведущий маркетолог", rank: 1, xp: 2_140, revenue: 312_000, clicks: 2_018 },
    { telegramId: 1110002, name: "Дмитрий Орлов", position: "Ведущий маркетолог", rank: 2, xp: 1_780, revenue: 264_000, clicks: 1_742 },
    { telegramId: 1110003, name: "Анна Петрова", position: "Старший маркетолог", rank: 3, xp: 1_465, revenue: 208_000, clicks: 1_436 },
    { telegramId: 884213675, name: "Алексей Смирнов", position: "Старший маркетолог", rank: 4, xp: 1_180, revenue: 186_400, clicks: 1_248 },
    { telegramId: 1110005, name: "Сергей Волков", position: "Маркетолог", rank: 5, xp: 960, revenue: 152_000, clicks: 1_064 },
    { telegramId: 1110006, name: "Екатерина Соколова", position: "Маркетолог", rank: 6, xp: 845, revenue: 131_500, clicks: 942 },
    { telegramId: 1110007, name: "Игорь Лебедев", position: "Маркетолог", rank: 7, xp: 720, revenue: 118_200, clicks: 836 },
    { telegramId: 1110008, name: "Наталья Кузнецова", position: "Стажёр-маркетолог", rank: 8, xp: 610, revenue: 94_600, clicks: 712 },
    { telegramId: 1110009, name: "Павел Морозов", position: "Стажёр-маркетолог", rank: 9, xp: 540, revenue: 82_300, clicks: 645 },
    { telegramId: 1110010, name: "Ольга Новикова", position: "Стажёр-маркетолог", rank: 10, xp: 430, revenue: 67_100, clicks: 528 },
  ],
  month: [
    { telegramId: 1110001, name: "Мария Ковалёва", position: "Ведущий маркетолог", rank: 1, xp: 8_600, revenue: 1_248_000, clicks: 8_164 },
    { telegramId: 1110002, name: "Дмитрий Орлов", position: "Ведущий маркетолог", rank: 2, xp: 7_120, revenue: 1_056_000, clicks: 6_985 },
    { telegramId: 1110003, name: "Анна Петрова", position: "Старший маркетолог", rank: 3, xp: 5_980, revenue: 842_000, clicks: 5_742 },
    { telegramId: 884213675, name: "Алексей Смирнов", position: "Старший маркетолог", rank: 4, xp: 4_870, revenue: 742_300, clicks: 4_820 },
    { telegramId: 1110005, name: "Сергей Волков", position: "Маркетолог", rank: 5, xp: 4_210, revenue: 618_400, clicks: 4_312 },
    { telegramId: 1110006, name: "Екатерина Соколова", position: "Маркетолог", rank: 6, xp: 3_760, revenue: 542_700, clicks: 3_908 },
    { telegramId: 1110007, name: "Игорь Лебедев", position: "Маркетолог", rank: 7, xp: 3_120, revenue: 476_500, clicks: 3_364 },
    { telegramId: 1110008, name: "Наталья Кузнецова", position: "Стажёр-маркетолог", rank: 8, xp: 2_680, revenue: 388_900, clicks: 2_915 },
    { telegramId: 1110009, name: "Павел Морозов", position: "Стажёр-маркетолог", rank: 9, xp: 2_240, revenue: 321_600, clicks: 2_540 },
    { telegramId: 1110010, name: "Ольга Новикова", position: "Стажёр-маркетолог", rank: 10, xp: 1_890, revenue: 274_300, clicks: 2_186 },
  ],
};
