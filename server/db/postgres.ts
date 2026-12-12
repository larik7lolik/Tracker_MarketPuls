/**
 * PostgreSQL (ТЗ §3, §10: «Валидация…», «Бэкапы БД ежедневно»).
 *
 * Подключается при заданном DATABASE_URL; при недоступности сервера
 * приложение продолжает работать на in-memory хранилище (демо-режим).
 */
import pg from "pg";

const connectionString = process.env.DATABASE_URL;

export const pgConfigured = Boolean(connectionString);

export const pool = connectionString
  ? new pg.Pool({
      connectionString,
      max: 5,
      connectionTimeoutMillis: 4_000,
      idleTimeoutMillis: 10_000,
    })
  : null;

let ready = false;

export function isReady(): boolean {
  return ready;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  telegram_id   BIGINT NOT NULL,
  name          TEXT NOT NULL,
  position      TEXT NOT NULL,
  referral_link TEXT,
  company_id    TEXT NOT NULL DEFAULT 'default',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, telegram_id)
);

CREATE TABLE IF NOT EXISTS kpi_events (
  id          BIGSERIAL PRIMARY KEY,
  telegram_id BIGINT NOT NULL,
  event_type  TEXT NOT NULL CHECK (event_type IN ('click','payment','revenue')),
  amount      NUMERIC(14,2) NOT NULL DEFAULT 0,
  ts          TIMESTAMPTZ NOT NULL,
  company_id  TEXT NOT NULL DEFAULT 'default',
  metadata    JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpi_events_user_ts ON kpi_events (telegram_id, ts);
CREATE INDEX IF NOT EXISTS idx_kpi_events_company ON kpi_events (company_id, ts);

CREATE TABLE IF NOT EXISTS plans (
  company_id TEXT NOT NULL DEFAULT 'default',
  period     TEXT NOT NULL CHECK (period IN ('day','week','month')),
  clicks     INTEGER NOT NULL DEFAULT 0,
  revenue    BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, period)
);
`;

/** Миграции для уже существующих БД (идемпотентные). */
const MIGRATIONS = `
ALTER TABLE users ADD COLUMN IF NOT EXISTS company_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT;
ALTER TABLE kpi_events ADD COLUMN IF NOT EXISTS company_id TEXT NOT NULL DEFAULT 'default';
`;

/** Создаёт схему при первом запуске. false → работаем на in-memory. */
export async function initDatabase(): Promise<boolean> {
  if (!pool) return false;
  try {
    await pool.query(SCHEMA);
    await pool.query(MIGRATIONS);
    ready = true;
    console.log("🐘 PostgreSQL: схема готова, события сохраняются в БД");
    return true;
  } catch (error) {
    console.warn(
      "⚠️  PostgreSQL недоступен — работаем на in-memory хранилище:",
      (error as Error).message,
    );
    return false;
  }
}

export interface StoredEventRow {
  telegram_id: number;
  event_type: "click" | "payment" | "revenue";
  amount: number;
  ts: number;
  company_id: string;
  metadata: Record<string, unknown> | null;
}

export interface StoredUserRow {
  telegram_id: number;
  name: string;
  position: string;
  referral_link: string | null;
  company_id: string;
  avatar?: string | null;
}

export interface StoredPlanRow {
  company_id: string;
  period: "day" | "week" | "month";
  clicks: number;
  revenue: number;
}

export async function loadEvents(): Promise<StoredEventRow[]> {
  if (!ready || !pool) return [];
  const { rows } = await pool.query(
    `SELECT telegram_id, event_type, amount, company_id,
            EXTRACT(EPOCH FROM ts)::bigint * 1000 AS ts,
            metadata
       FROM kpi_events
      ORDER BY ts ASC`,
  );
  return rows as StoredEventRow[];
}

export async function loadUsers(): Promise<StoredUserRow[]> {
  if (!ready || !pool) return [];
  const { rows } = await pool.query(
    `SELECT telegram_id, name, position, referral_link, company_id, avatar FROM users`,
  );
  return rows as StoredUserRow[];
}

export async function loadPlans(): Promise<StoredPlanRow[]> {
  if (!ready || !pool) return [];
  const { rows } = await pool.query(
    `SELECT company_id, period, clicks, revenue FROM plans`,
  );
  return rows as StoredPlanRow[];
}

export async function insertEvent(
  row: Omit<StoredEventRow, "ts" | "metadata"> & {
    ts: number;
    metadata: Record<string, unknown> | null;
  },
): Promise<void> {
  if (!ready || !pool) return;
  await pool.query(
    `INSERT INTO kpi_events (telegram_id, event_type, amount, ts, company_id, metadata)
     VALUES ($1, $2, $3, to_timestamp($4 / 1000.0), $5, $6)`,
    [row.telegram_id, row.event_type, row.amount, row.ts, row.company_id, row.metadata],
  );
}

export async function upsertUser(row: StoredUserRow): Promise<void> {
  if (!ready || !pool) return;
  await pool.query(
    `INSERT INTO users (telegram_id, name, position, referral_link, company_id)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (company_id, telegram_id) DO NOTHING`,
    [row.telegram_id, row.name, row.position, row.referral_link, row.company_id],
  );
}

/** Сохранить/удалить аватар маркетолога. */
export async function updateAvatar(
  telegramId: number,
  company: string,
  avatar: string | null,
): Promise<void> {
  if (!ready || !pool) return;
  await pool.query(
    `UPDATE users SET avatar = $3 WHERE telegram_id = $1 AND company_id = $2`,
    [telegramId, company, avatar],
  );
}

/** Удалить маркетолога и его KPI-события из PostgreSQL. */
export async function deleteUser(
  telegramId: number,
  company: string,
): Promise<void> {
  if (!ready || !pool) return;
  await pool.query(
    `DELETE FROM kpi_events WHERE telegram_id = $1 AND company_id = $2`,
    [telegramId, company],
  );
  await pool.query(
    `DELETE FROM users WHERE telegram_id = $1 AND company_id = $2`,
    [telegramId, company],
  );
}

export async function upsertPlan(row: {
  company: string;
  period: string;
  clicks: number;
  revenue: number;
}): Promise<void> {
  if (!ready || !pool) return;
  await pool.query(
    `INSERT INTO plans (company_id, period, clicks, revenue)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (company_id, period)
     DO UPDATE SET clicks = EXCLUDED.clicks,
                   revenue = EXCLUDED.revenue,
                   updated_at = now()`,
    [row.company, row.period, row.clicks, row.revenue],
  );
}

/** Health-check для /api/v1/health */
export async function dbHealth(): Promise<{ configured: boolean; connected: boolean }> {
  if (!pool) return { configured: false, connected: false };
  try {
    await pool.query("SELECT 1");
    return { configured: true, connected: ready };
  } catch {
    return { configured: true, connected: false };
  }
}
