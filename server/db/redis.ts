/**
 * Redis-кэш (ТЗ §3: «Redis для кэширования»).
 *
 * Подключается при REDIS_URL; без него работает прозрачный
 * in-memory кэш с тем же API (TTL ограничен 5 минут).
 */
import Redis from "ioredis";

const redisUrl = process.env.REDIS_URL;

let client: Redis | null = null;
let ready = false;

/** Резервный кэш в памяти (один процесс / демо-режим). */
const memory = new Map<string, { value: string; expiresAt: number }>();

const MEMORY_MAX_TTL = 300;

export async function initRedis(): Promise<boolean> {
  if (!redisUrl) return false;
  try {
    const redis = new Redis(redisUrl, {
      lazyConnect: true,
      connectTimeout: 3_000,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null, // не ретраим — просто отключаемся
    });
    await redis.ping();
    client = redis;
    ready = true;
    console.log("⚡ Redis: кэш рейтинга подключён");
    redis.on("error", () => {
      /* теряем соединение — переходим на memory */
    });
    return true;
  } catch (error) {
    console.warn(
      "⚠️  Redis недоступен — используем in-memory кэш:",
      (error as Error).message,
    );
    return false;
  }
}

export async function cacheGet(key: string): Promise<string | null> {
  if (ready && client) {
    try {
      return await client.get(key);
    } catch {
      /* падаем в memory */
    }
  }
  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry.value;
}

export async function cacheSet(key: string, value: string, ttlSeconds: number): Promise<void> {
  if (ready && client) {
    try {
      await client.set(key, value, "EX", ttlSeconds);
      return;
    } catch {
      /* падаем в memory */
    }
  }
  memory.set(key, {
    value,
    expiresAt: Date.now() + Math.min(ttlSeconds, MEMORY_MAX_TTL) * 1000,
  });
}

export function cacheBackend(): "redis" | "memory" {
  return ready && client ? "redis" : "memory";
}
