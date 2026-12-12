/**
 * Хранилище KPI: агрегация webhook-событий, рейтинги, планы.
 *
 * Multi-tenant (ТЗ §10): данные изолированы по company_id
 * (заголовок X-Company-Id, по умолчанию "default").
 *
 * Данные живут в памяти; при наличии PostgreSQL дублируются в БД
 * и восстанавливаются из неё при старте (production-режим).
 */
import * as db from "./db/postgres";
import { seedUsers, type SeedUser } from "./seed";

export type EventType = "click" | "payment" | "revenue";
export type FixedPeriod = "day" | "week" | "month";
export type Period = FixedPeriod | "custom";

export interface ExternalKpiEvent {
  referral_link?: string;
  telegram_id: number;
  event_type: EventType;
  amount?: number;
  timestamp?: string;
  /** Multi-tenant: компания-потребитель события */
  company_id?: string;
  metadata?: Record<string, unknown>;
}

export interface Range {
  /** epoch ms */
  from: number;
  to: number;
}

interface StoredEvent {
  telegramId: number;
  eventType: EventType;
  amount: number;
  ts: number;
  company: string;
}

export interface Plan {
  company: string;
  period: FixedPeriod;
  clicks: number;
  revenue: number;
}

const DEFAULT_COMPANY = "default";

/** Ключ: company:telegramId — изоляция между компаниями. */
const userKey = (company: string, telegramId: number): string =>
  `${company}:${telegramId}`;

const users = new Map<string, SeedUser>();
const events: StoredEvent[] = [];
const plans = new Map<string, Plan>();

for (const user of seedUsers) {
  users.set(userKey(user.company ?? DEFAULT_COMPANY, user.telegramId), {
    ...user,
    base: { ...user.base },
  });
}

/* Границы периодов: день — с 00:00, неделя — с понедельника, месяц — с 1 числа (ТЗ §2.3). */
function periodStart(period: Period, now = new Date()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (period === "day") return d.getTime();
  if (period === "month") {
    d.setDate(1);
    return d.getTime();
  }
  const weekday = d.getDay() === 0 ? 7 : d.getDay(); // Пн = 1
  d.setDate(d.getDate() - (weekday - 1));
  return d.getTime();
}

/** Начисление XP по правилам ТЗ §4.2. */
function xpFor(eventType: EventType, amount: number): number {
  if (eventType === "click") return 1;
  if (eventType === "payment") return 10 + Math.floor((amount / 1000) * 5);
  return Math.floor((amount / 1000) * 5);
}

export interface ApplyResult {
  ok: boolean;
  error?: string;
  xpGained?: number;
  xpBefore?: number;
  xpAfter?: number;
}

/** Приём события от внешней системы (webhook / ручной ввод). */
export function applyEvent(event: ExternalKpiEvent): ApplyResult {
  if (!Number.isFinite(event.telegram_id)) return { ok: false, error: "telegram_id обязателен" };
  if (!["click", "payment", "revenue"].includes(event.event_type)) {
    return { ok: false, error: "event_type: click | payment | revenue" };
  }

  const company = event.company_id ?? DEFAULT_COMPANY;
  const amount = Math.max(0, Number(event.amount ?? 0));
  const ts = event.timestamp ? Date.parse(event.timestamp) : Date.now();
  if (Number.isNaN(ts)) return { ok: false, error: "Некорректный timestamp" };

  const key = userKey(company, event.telegram_id);
  if (!users.has(key)) {
    // Новый маркетолог: создаём профиль при первом событии (ТЗ §1.1)
    const created: SeedUser = {
      telegramId: event.telegram_id,
      name: (event.metadata?.client_name as string) ?? `Маркетолог ${event.telegram_id}`,
      position: "Стажёр-маркетолог",
      referralLink: event.referral_link,
      company,
      base: {
        day: { clicks: 0, uniqueClicks: 0, payments: 0, revenue: 0, xp: 0 },
        week: { clicks: 0, uniqueClicks: 0, payments: 0, revenue: 0, xp: 0 },
        month: { clicks: 0, uniqueClicks: 0, payments: 0, revenue: 0, xp: 0 },
      },
    };
    users.set(key, created);
    void db
      .upsertUser({
        telegram_id: created.telegramId,
        name: created.name,
        position: created.position,
        referral_link: created.referralLink ?? null,
        company_id: company,
      })
      .catch((err) => loggerSafe("PG upsert user", err));
  }

  /* XP до события — для определения перехода уровня (ТЗ §6.1) */
  const xpBefore = getKpi(event.telegram_id, "week", undefined, company)?.xp ?? 0;
  const xpGained = xpFor(event.event_type, amount);

  events.push({
    telegramId: event.telegram_id,
    eventType: event.event_type,
    amount,
    ts,
    company,
  });
  void db
    .insertEvent({
      telegram_id: event.telegram_id,
      event_type: event.event_type,
      amount,
      ts,
      company_id: company,
      metadata: event.metadata ?? null,
    })
    .catch((err) => loggerSafe("PG insert event", err));

  return { ok: true, xpGained, xpBefore, xpAfter: xpBefore + xpGained };
}

function loggerSafe(scope: string, err: Error): void {
  console.warn(`⚠️  ${scope}:`, err.message);
}

/* ---------- Создание пользователя админом (ТЗ §1.3) ---------- */

/** Должности по ТЗ §1.3. */
export const POSITIONS = [
  "Стажёр-маркетолог",
  "Маркетолог",
  "Старший маркетолог",
  "Ведущий маркетолог",
  "Руководитель направления",
] as const;

export interface NewUserInput {
  telegramId?: number;
  name: string;
  position?: string;
  referralLink?: string;
  company?: string;
}

const emptyBase = (): SeedUser["base"] => ({
  day: { clicks: 0, uniqueClicks: 0, payments: 0, revenue: 0, xp: 0 },
  week: { clicks: 0, uniqueClicks: 0, payments: 0, revenue: 0, xp: 0 },
  month: { clicks: 0, uniqueClicks: 0, payments: 0, revenue: 0, xp: 0 },
});

export function createUser(
  input: NewUserInput,
): { ok: true; user: SeedUser } | { ok: false; error: string } {
  const name = input.name?.trim();
  if (!name) return { ok: false, error: "Имя обязательно" };
  if (name.length > 100) return { ok: false, error: "Имя до 100 символов" };

  const company = input.company ?? DEFAULT_COMPANY;
  const telegramId =
    input.telegramId && Number.isFinite(input.telegramId) && input.telegramId > 0
      ? Math.round(input.telegramId)
      : // Demo-id, если Telegram ID не указан (в проде требуем реальный)
        Math.floor(Math.random() * 900_000_000) + 100_000_000;

  const key = userKey(company, telegramId);
  if (users.has(key)) {
    return { ok: false, error: `Маркетолог с Telegram ID ${telegramId} уже существует` };
  }

  const position =
    input.position && (POSITIONS as readonly string[]).includes(input.position)
      ? input.position
      : POSITIONS[0];

  const user: SeedUser = {
    telegramId,
    name,
    position,
    referralLink: input.referralLink?.trim() || undefined,
    company,
    avatar: null,
    base: emptyBase(),
  };

  users.set(key, user);
  void db
    .upsertUser({
      telegram_id: telegramId,
      name,
      position,
      referral_link: user.referralLink ?? null,
      company_id: company,
    })
    .catch((err) => loggerSafe("PG insert user", err));

  return { ok: true, user };
}

/** Удаление маркетолога админом: из команды + его KPI-события. */
export function deleteUser(
  telegramId: number,
  company: string = DEFAULT_COMPANY,
): SeedUser | null {
  const key = userKey(company, telegramId);
  const user = users.get(key);
  if (!user) return null;

  users.delete(key);
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.telegramId === telegramId && e.company === company) events.splice(i, 1);
  }
  void db
    .deleteUser(telegramId, company)
    .catch((err) => loggerSafe("PG delete user", err));

  return user;
}

/* ---------- Планы KPI (админ-панель, ТЗ §10 «настраивается админом») ---------- */
export function setPlan(plan: Omit<Plan, "company"> & { company?: string }): Plan {
  const full: Plan = { company: plan.company ?? DEFAULT_COMPANY, ...plan };
  plans.set(`${full.company}:${full.period}`, full);
  void db.upsertPlan(full).catch((err) => loggerSafe("PG upsert plan", err));
  return full;
}

export function getPlans(company: string = DEFAULT_COMPANY): Plan[] {
  return (["day", "week", "month"] as FixedPeriod[])
    .map((period) => plans.get(`${company}:${period}`))
    .filter((p): p is Plan => Boolean(p));
}

/* ---------- Восстановление из PostgreSQL ---------- */

export function restoreState(
  eventRows: db.StoredEventRow[],
  userRows: db.StoredUserRow[],
  planRows: db.StoredPlanRow[] = [],
): void {
  for (const row of userRows) {
    const company = row.company_id ?? DEFAULT_COMPANY;
    const key = userKey(company, row.telegram_id);
    if (users.has(key)) continue;
    users.set(key, {
      telegramId: row.telegram_id,
      name: row.name,
      position: row.position,
      referralLink: row.referral_link ?? undefined,
      company,
      avatar: row.avatar ?? null,
      base: {
        day: { clicks: 0, uniqueClicks: 0, payments: 0, revenue: 0, xp: 0 },
        week: { clicks: 0, uniqueClicks: 0, payments: 0, revenue: 0, xp: 0 },
        month: { clicks: 0, uniqueClicks: 0, payments: 0, revenue: 0, xp: 0 },
      },
    });
  }

  for (const row of eventRows) {
    events.push({
      telegramId: row.telegram_id,
      eventType: row.event_type,
      amount: Number(row.amount),
      ts: row.ts,
      company: row.company_id ?? DEFAULT_COMPANY,
    });
  }

  for (const row of planRows) {
    plans.set(`${row.company_id}:${row.period}`, {
      company: row.company_id,
      period: row.period,
      clicks: row.clicks,
      revenue: row.revenue,
    });
  }

  if (eventRows.length || userRows.length || planRows.length) {
    console.log(
      `🐘 Восстановлено из PostgreSQL: ${eventRows.length} событий, ${userRows.length} профилей, ${planRows.length} планов`,
    );
  }
}

/** Снимок состояния — для ежедневных бэкапов (ТЗ §10). */
export function snapshot(): {
  generatedAt: string;
  users: SeedUser[];
  events: StoredEvent[];
  plans: Plan[];
} {
  return {
    generatedAt: new Date().toISOString(),
    users: [...users.values()],
    events: [...events],
    plans: [...plans.values()],
  };
}

/* ---------- KPI ---------- */

export interface KpiSnapshot {
  telegramId: number;
  company: string;
  period: Period;
  clicks: number;
  uniqueClicks: number;
  payments: number;
  revenue: number;
  conversion: number;
  avgCheck: number;
  xp: number;
  plan: Plan | null;
}

/** Итоги маркетолога: база + события за период (или произвольный диапазон). */
export function getKpi(
  telegramId: number,
  period: Period,
  range?: Range,
  company: string = DEFAULT_COMPANY,
): KpiSnapshot | null {
  const user = users.get(userKey(company, telegramId));
  if (!user) return null;

  let base: SeedUser["base"]["day"];
  let from: number;
  let to = Number.POSITIVE_INFINITY;

  if (period === "custom" && range) {
    /* Произвольный период: база пропорционально дням (month-база / 30).
       range.to — конец дня, поэтому сутки = разница + 1мс. */
    const days = Math.max(1, Math.round((range.to - range.from + 1) / 86_400_000));
    const factor = days / 30;
    const month = user.base.month;
    base = {
      clicks: Math.round(month.clicks * factor),
      uniqueClicks: Math.round(month.uniqueClicks * factor),
      payments: Math.round(month.payments * factor),
      revenue: Math.round(month.revenue * factor),
      xp: Math.round(month.xp * factor),
    };
    from = range.from;
    to = range.to;
  } else {
    const fixed: FixedPeriod = period === "custom" ? "week" : period;
    base = user.base[fixed];
    from = periodStart(fixed);
  }

  let clicks = base.clicks;
  let payments = base.payments;
  let revenue = base.revenue;
  let xp = base.xp;

  for (const e of events) {
    if (e.telegramId !== telegramId || e.company !== company) continue;
    if (e.ts < from || e.ts > to) continue;
    if (e.eventType === "click") clicks += 1;
    if (e.eventType === "payment") {
      payments += 1;
      revenue += e.amount;
    }
    if (e.eventType === "revenue") revenue += e.amount;
    xp += xpFor(e.eventType, e.amount);
  }

  const fixedPeriod: FixedPeriod = period === "custom" ? "week" : period;

  return {
    telegramId,
    company,
    period,
    clicks,
    uniqueClicks: Math.round(clicks * 0.78),
    payments,
    revenue,
    conversion: clicks > 0 ? (payments / clicks) * 100 : 0,
    avgCheck: payments > 0 ? revenue / payments : 0,
    xp,
    plan: plans.get(`${company}:${fixedPeriod}`) ?? null,
  };
}

/* ---------- Рейтинг ---------- */

export interface RatingRow {
  rank: number;
  telegramId: number;
  name: string;
  position: string;
  xp: number;
  revenue: number;
  clicks: number;
}

/** Рейтинг компании за период (ТЗ: экран «Рейтинг», позиция пользователя). */
export function getRating(period: Period, company: string = DEFAULT_COMPANY): RatingRow[] {
  const effective: Period = period === "custom" ? "week" : period;
  const rows: RatingRow[] = [];

  for (const user of users.values()) {
    if ((user.company ?? DEFAULT_COMPANY) !== company) continue;
    const snapshot = getKpi(user.telegramId, effective, undefined, company);
    if (!snapshot) continue;
    rows.push({
      rank: 0,
      telegramId: user.telegramId,
      name: user.name,
      position: user.position,
      xp: snapshot.xp,
      revenue: snapshot.revenue,
      clicks: snapshot.clicks,
    });
  }

  rows.sort((a, b) => b.xp - a.xp || b.revenue - a.revenue);
  rows.forEach((row, i) => (row.rank = i + 1));
  return rows;
}

export function getUser(
  telegramId: number,
  company: string = DEFAULT_COMPANY,
): SeedUser | undefined {
  return users.get(userKey(company, telegramId));
}

/** Сохранить/удалить аватар (ТЗ §1.2: «Аватар из Telegram» + загрузка). */
export function setAvatar(
  telegramId: number,
  company: string,
  avatar: string | null,
): boolean {
  const user = users.get(userKey(company, telegramId));
  if (!user) return false;
  user.avatar = avatar;
  void db
    .updateAvatar(telegramId, company, avatar)
    .catch((err) => loggerSafe("PG update avatar", err));
  return true;
}

export function stats(): { users: number; events: number; companies: number } {
  const companies = new Set([...users.values()].map((u) => u.company ?? DEFAULT_COMPANY));
  return { users: users.size, events: events.length, companies: companies.size };
}
