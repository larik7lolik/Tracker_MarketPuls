/**
 * Клиент REST API MarketPulse.
 * Если сервер недоступен — фронтенд работает на моковых данных (демо-режим).
 */
import type { FixedPeriod, KpiPlan, RatingEntry, RatingPeriod } from "@/entities/types";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3001";
const TIMEOUT_MS = 2500;

async function request<T>(path: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/api/v1${path}`, {
      signal: controller.signal,
      headers: { Authorization: `Bearer ${import.meta.env.VITE_API_TOKEN ?? "dev-token"}` },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Проверка доступности API (для индикатора в профиле). */
export async function fetchHealth(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/api/v1/health`, { signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

interface RatingResponse {
  period: string;
  entries: Array<{
    rank: number;
    telegramId: number;
    name: string;
    position: string;
    xp: number;
    revenue: number;
    clicks: number;
  }>;
}

/** Рейтинг с сервера; null → используем моки. */
export async function fetchRating(period: RatingPeriod): Promise<RatingEntry[] | null> {
  const data = await request<RatingResponse>(`/rating?period=${period}`);
  return data?.entries ?? null;
}

/* ---------- Админ-панель (планы KPI, ТЗ §10) ---------- */

const ADMIN_TOKEN = import.meta.env.VITE_ADMIN_TOKEN ?? "admin-dev-token";

async function adminRequest<T>(path: string, init?: RequestInit): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/api/v1${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${import.meta.env.VITE_API_TOKEN ?? "dev-token"}`,
        "X-Admin-Token": ADMIN_TOKEN,
        "X-Company-Id": "default",
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** KPI команды с сервера; null → моки. */
export async function fetchTeam(period: FixedPeriod): Promise<RatingEntry[] | null> {
  const data = await adminRequest<{ entries: RatingEntry[] }>(
    `/admin/team?period=${period}`,
  );
  return data?.entries ?? null;
}

export async function fetchPlans(): Promise<KpiPlan[] | null> {
  const data = await adminRequest<{ plans: KpiPlan[] }>("/admin/plans");
  return data?.plans ?? null;
}

export async function savePlan(plan: KpiPlan): Promise<boolean> {
  const result = await adminRequest<unknown>("/admin/plans", {
    method: "POST",
    body: JSON.stringify(plan),
  });
  return result !== null;
}

export interface NewUserPayload {
  name: string;
  position: string;
  telegramId?: number;
  referralLink?: string;
}

/** Создание маркетолога админом (ТЗ §1.3). false → ошибка/offline. */
export async function createTeamUser(payload: NewUserPayload): Promise<boolean> {
  const result = await adminRequest<unknown>("/admin/users", {
    method: "POST",
    body: JSON.stringify({
      name: payload.name,
      position: payload.position,
      telegram_id: payload.telegramId,
      referral_link: payload.referralLink,
    }),
  });
  return result !== null;
}

/** Удаление маркетолога админом. false → ошибка/offline. */
export async function deleteTeamUser(telegramId: number): Promise<boolean> {
  const result = await adminRequest<unknown>(`/admin/users/${telegramId}`, {
    method: "DELETE",
  });
  return result !== null;
}

/** Загрузка/удаление аватара на сервере (best-effort). */
export async function uploadAvatar(
  telegramId: number,
  avatar: string | null,
): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/api/v1/users/${telegramId}/avatar`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${import.meta.env.VITE_API_TOKEN ?? "dev-token"}`,
        "X-Company-Id": "default",
      },
      body: JSON.stringify({ avatar_base64: avatar }),
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
