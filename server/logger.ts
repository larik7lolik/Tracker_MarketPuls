/** Структурное логирование и middleware (ТЗ §10: «Логирование ошибок»). */
import type { NextFunction, Request, Response } from "express";

type Level = "info" | "warn" | "error";

function write(level: Level, message: string, meta?: Record<string, unknown>): void {
  const entry = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    message,
    ...meta,
  });
  if (level === "error") console.error(entry);
  else if (level === "warn") console.warn(entry);
  else console.log(entry);
}

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) => write("info", message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => write("warn", message, meta),
  error: (message: string, meta?: Record<string, unknown>) => write("error", message, meta),
};

/** Лог запросов: метод, путь, статус, длительность. */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
    write(level, `${req.method} ${req.originalUrl}`, {
      status: res.statusCode,
      ms: Math.round(durationMs * 10) / 10,
      ip: req.ip,
    });
  });
  next();
}

/** Финальный обработчик ошибок → 500 + лог. */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  logger.error("Unhandled error", {
    method: req.method,
    path: req.originalUrl,
    error: err.message,
    stack: err.stack?.split("\n")[1]?.trim(),
  });
  if (!res.headersSent) {
    res.status(500).json({ error: "Internal Server Error" });
  }
}
