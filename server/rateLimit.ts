/**
 * In-memory rate limiting (ТЗ §10: «Rate limiting на API»).
 * Для multi-instance продакшена хранилище счётчиков выносится в Redis.
 */
import type { NextFunction, Request, Response } from "express";

interface Options {
  /** Окно в миллисекундах */
  windowMs: number;
  /** Максимум запросов за окно */
  max: number;
  /** Префикс ключа (разные лимиты на разные маршруты) */
  keyPrefix: string;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/* Периодическая уборка просроченных счётчиков */
const sweeper = setInterval(
  () => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  },
  60_000,
);
sweeper.unref();

export function rateLimit({ windowMs, max, keyPrefix }: Options) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = `${keyPrefix}:${req.ip ?? "unknown"}`;

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, max - bucket.count);

    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(remaining));

    if (bucket.count > max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(retryAfter));
      res.status(429).json({
        error: "Too Many Requests",
        message: `Слишком много запросов. Повторите через ${retryAfter} с.`,
      });
      return;
    }

    next();
  };
}
