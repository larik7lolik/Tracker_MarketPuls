/** Доменные типы MarketPulse (по ТЗ, модули 2–4). */

export type KpiPeriod = "day" | "week" | "month" | "custom";

export interface DateRange {
  /** yyyy-mm-dd */
  from: string;
  /** yyyy-mm-dd */
  to: string;
}

export interface User {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
  position: string;
  joinedAt: string; // ISO-дата присоединения к компании
}

export interface MetricPoint {
  label: string;
  clicks: number;
  payments: number;
  revenue: number;
}

export interface KpiTotals {
  clicks: number;
  uniqueClicks: number;
  payments: number;
  revenue: number;
  prev: { clicks: number; payments: number; revenue: number };
  plan: { clicks: number; revenue: number };
}

export interface Bonus {
  id: string;
  date: string;
  amount: number;
  reason: string;
  status: "available" | "blocked" | "paid";
}

export interface Level {
  id: number;
  name: string;
  icon: string;
  minXp: number;
  bonus: string;
  perks: string[];
}

export interface Achievement {
  id: string;
  icon: string;
  title: string;
  description: string;
  unlocked: boolean;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: "success" | "info";
}

export type RatingPeriod = "week" | "month";

export type FixedPeriod = "day" | "week" | "month";

export interface KpiPlan {
  company?: string;
  period: FixedPeriod;
  clicks: number;
  revenue: number;
}

export interface RatingEntry {
  telegramId: number;
  name: string;
  position: string;
  rank: number;
  xp: number;
  revenue: number;
  clicks: number;
}
