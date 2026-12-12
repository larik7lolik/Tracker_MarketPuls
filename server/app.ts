/**
 * REST API + Webhook MarketPulse (ТЗ §5.1, §6, §9, §10).
 *
 * POST /api/v1/external/kpi        — webhook внешних систем (GetCourse, CRM…)
 * GET  /api/v1/kpi                 — KPI маркетолога (период или from/to)
 * POST /api/v1/kpi                 — ручной ввод данных (ТЗ §8)
 * GET  /api/v1/rating              — рейтинг компании (кэш Redis/memory)
 * GET  /api/v1/users/:id/profile   — профиль маркетолога
 * POST /api/v1/users/:id/avatar    — загрузка/удаление аватара
 * POST /api/v1/auth/token          — выдача JWT с expiration
 * POST /api/v1/auth/telegram       — вход через Telegram (initData → JWT)
 * POST /api/v1/notifications/email  — e-mail уведомления (ТЗ §6.2)
 * POST /api/v1/notifications/telegram — пуш от бота (ТЗ §6.2)
 * GET  /api/v1/admin/team          — [admin] KPI команды
 * GET  /api/v1/admin/plans         — [admin] планы KPI
 * POST /api/v1/admin/plans         — [admin] установка планов
 * POST /api/v1/admin/users         — [admin] создание маркетолога (ТЗ §1.3)
 * DELETE /api/v1/admin/users/:id   — [admin] удаление маркетолога
 * GET  /api/v1/health              — статус сервера, БД и кэша
 *
 * Multi-tenant: заголовок X-Company-Id (по умолчанию "default").
 * Rate limiting: общий 300/мин, webhook 120/мин, auth 10/мин (ТЗ §10).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { apiToken, isAuthorized, signJwt, verifyJwtPayload } from "./auth";
import { notifyOnEvent, sendTelegram } from "./bot";
import { dbHealth } from "./db/postgres";
import { cacheBackend, cacheGet, cacheSet } from "./db/redis";
import { errorHandler, logger, requestLogger } from "./logger";
import { composeBonusEmail, composeDigestEmail, sendEmail } from "./notifications";
import { rateLimit } from "./rateLimit";
import { telegramAuthMode, validateInitData } from "./telegramAuth";
import {
  applyEvent,
  createUser,
  deleteUser,
  getKpi,
  getPlans,
  getRating,
  getUser,
  setAvatar,
  setPlan,
  stats,
  type FixedPeriod,
  type Period,
  type Range,
} from "./store";

export const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(requestLogger);

/* ---------- Rate limiting (ТЗ §10) ---------- */
const generalLimit = rateLimit({ windowMs: 60_000, max: 300, keyPrefix: "api" });
const webhookLimit = rateLimit({ windowMs: 60_000, max: 120, keyPrefix: "wh" });
const authLimit = rateLimit({ windowMs: 60_000, max: 10, keyPrefix: "auth" });

const adminToken = process.env.MP_ADMIN_TOKEN ?? "admin-dev-token";

const fixedPeriods: FixedPeriod[] = ["day", "week", "month"];

function readPeriod(value: unknown): Period {
  return fixedPeriods.includes(value as FixedPeriod) ? (value as FixedPeriod) : "week";
}

/** Произвольный период: from/to в формате yyyy-mm-dd (ТЗ §2.3). */
function readRange(from: unknown, to: unknown): Range | null {
  if (typeof from !== "string" || typeof to !== "string") return null;
  const fromMs = Date.parse(`${from}T00:00:00`);
  const toMs = Date.parse(`${to}T23:59:59`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs) || fromMs > toMs) return null;
  return { from: fromMs, to: toMs };
}

/** Multi-tenant: компания из JWT (если вход через Telegram), иначе заголовок. */
function companyOf(req: Request): string {
  const fromJwt = verifyJwtPayload(bearer(req))?.company;
  if (typeof fromJwt === "string" && fromJwt.trim()) return fromJwt.trim();
  const raw = req.headers["x-company-id"];
  return typeof raw === "string" && raw.trim() ? raw.trim() : "default";
}

function bearer(req: Request): string {
  const header = req.headers.authorization;
  return header?.startsWith("Bearer ") ? header.slice(7) : "";
}

/** Bearer-авторизация для всех защищённых маршрутов. */
function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!isAuthorized(req.headers.authorization)) {
    res.status(401).json({ error: "Unauthorized: Authorization: Bearer <token>" });
    return;
  }
  next();
}

/** Админ-доступ: X-Admin-Token или Bearer service-токена. */
function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const ok =
    req.headers["x-admin-token"] === adminToken || bearer(req) === apiToken;
  if (!ok) {
    res.status(403).json({ error: "Forbidden: X-Admin-Token required" });
    return;
  }
  next();
}

app.use("/api/v1", generalLimit);

/* ---------- Health ---------- */
app.get("/api/v1/health", async (_req, res) => {
  const database = await dbHealth();
  res.json({
    status: "ok",
    service: "marketpulse-api",
    version: "0.3.0",
    storage: database.connected ? "postgresql" : "memory",
    cache: cacheBackend(),
    rate_limit: { general: "300/min", webhook: "120/min", auth: "10/min" },
    telegram_auth: telegramAuthMode(),
    ...stats(),
  });
});

/* ---------- JWT для интеграций ---------- */
app.post("/api/v1/auth/token", authLimit, (req, res) => {
  const { client_id, token } = req.body ?? {};
  if (token !== apiToken && bearer(req) !== apiToken) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const jwt = signJwt({ sub: String(client_id ?? "external-system") }, 3600);
  res.json({ access_token: jwt, token_type: "Bearer", expires_in: 3600 });
});

/* ---------- Вход через Telegram (валидация initData, ТЗ §9) ---------- */
app.post("/api/v1/auth/telegram", authLimit, (req, res) => {
  const { init_data } = req.body ?? {};
  if (typeof init_data !== "string" || !init_data.trim()) {
    res.status(400).json({ error: "init_data обязателен" });
    return;
  }

  const result = validateInitData(init_data);
  if (!result.ok) {
    logger.warn("auth: telegram initData rejected", { error: result.error });
    res.status(401).json({ error: result.error });
    return;
  }

  const company = companyOf(req);
  const tgUser = result.user;

  /* Первый вход → автосоздание профиля (ТЗ §1.3: стартовая должность) */
  let user = getUser(tgUser.id, company);
  if (!user) {
    const created = createUser({
      telegramId: tgUser.id,
      name: `${tgUser.first_name}${tgUser.last_name ? ` ${tgUser.last_name}` : ""}`.trim(),
      company,
    });
    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }
    user = created.user;
    logger.info("auth: auto-provisioned user", {
      telegramId: tgUser.id,
      company,
    });
  }

  const expiresIn = 24 * 3600;
  const jwt = signJwt({ sub: String(tgUser.id), name: user.name, company }, expiresIn);

  logger.info("auth: telegram login", {
    telegramId: tgUser.id,
    company,
    mode: result.demo ? "demo" : "hmac",
  });
  res.json({
    access_token: jwt,
    token_type: "Bearer",
    expires_in: expiresIn,
    demo: result.demo,
    user: {
      telegramId: tgUser.id,
      name: user.name,
      position: user.position,
      username: tgUser.username ?? null,
      photo_url: tgUser.photo_url ?? null,
    },
  });
});

/* ---------- Webhook внешних систем (ТЗ §5.1) ---------- */
app.post("/api/v1/external/kpi", webhookLimit, requireAuth, (req, res) => {
  const result = applyEvent(req.body ?? {});
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }

  /* Пуши от бота: оплата и переход уровня (ТЗ §6.1) */
  if (typeof req.body?.telegram_id === "number") {
    void notifyOnEvent({
      telegramId: req.body.telegram_id,
      eventType: req.body.event_type,
      amount: Number(req.body.amount ?? 0),
      xpBefore: result.xpBefore ?? 0,
      xpAfter: result.xpAfter ?? 0,
    });
  }

  res.status(202).json({ accepted: true, xp_gained: result.xpGained });
});

/* ---------- KPI ---------- */
app.get("/api/v1/kpi", requireAuth, (req, res) => {
  const telegramId = Number(req.query.telegram_id);
  if (!Number.isFinite(telegramId)) {
    res.status(400).json({ error: "telegram_id обязателен" });
    return;
  }

  const range = readRange(req.query.from, req.query.to);
  const period: Period = range ? "custom" : readPeriod(req.query.period);

  const snapshot = getKpi(telegramId, period, range ?? undefined, companyOf(req));
  if (!snapshot) {
    res.status(404).json({ error: "Профиль не найден" });
    return;
  }
  res.json(snapshot);
});

app.post("/api/v1/kpi", requireAuth, (req, res) => {
  const { telegram_id, event_type, amount, count } = req.body ?? {};
  /* count — сколько событий принять за раз (ручной ввод: «10 переходов») */
  const times = Math.min(200, Math.max(1, Math.floor(Number(count ?? 1)) || 1));
  const payload = {
    telegram_id: Number(telegram_id),
    event_type,
    amount: Number(amount ?? 0),
    timestamp: new Date().toISOString(),
    company_id: companyOf(req),
  };

  let xpGained = 0;
  let xpBefore: number | undefined;
  let xpAfter: number | undefined;
  for (let i = 0; i < times; i += 1) {
    const result = applyEvent(payload);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    xpGained += result.xpGained ?? 0;
    xpBefore ??= result.xpBefore;
    xpAfter = result.xpAfter;
  }

  if (Number.isFinite(Number(telegram_id)) && event_type === "payment") {
    void notifyOnEvent({
      telegramId: Number(telegram_id),
      eventType: "payment",
      amount: Number(amount ?? 0) * times,
      xpBefore: xpBefore ?? 0,
      xpAfter: xpAfter ?? 0,
    });
  }

  res.status(201).json({ created: true, xp_gained: xpGained, count: times });
});

/* ---------- Рейтинг (ТЗ: экран «Рейтинг») — кэш 60 с ---------- */
app.get("/api/v1/rating", requireAuth, async (req, res) => {
  const period = readPeriod(req.query.period);
  const company = companyOf(req);
  const cacheKey = `rating:${company}:${period}`;

  const cached = await cacheGet(cacheKey);
  if (cached) {
    res.json({ period, entries: JSON.parse(cached), cached: true });
    return;
  }

  const entries = getRating(period, company);
  await cacheSet(cacheKey, JSON.stringify(entries), 60);
  res.json({ period, entries, cached: false });
});

/* ---------- Профиль ---------- */
app.get("/api/v1/users/:id/profile", requireAuth, (req, res) => {
  const user = getUser(Number(req.params.id), companyOf(req));
  if (!user) {
    res.status(404).json({ error: "Профиль не найден" });
    return;
  }
  res.json({
    telegramId: user.telegramId,
    name: user.name,
    position: user.position,
    referralLink: user.referralLink,
    company: user.company ?? "default",
    avatar: user.avatar ?? null,
  });
});

/** Загрузка/удаление аватара (ТЗ §1.2). */
app.post("/api/v1/users/:id/avatar", requireAuth, (req, res) => {
  const telegramId = Number(req.params.id);
  if (!Number.isFinite(telegramId)) {
    res.status(400).json({ error: "Некорректный id" });
    return;
  }

  const { avatar_base64 } = req.body ?? {};
  if (avatar_base64 !== null) {
    if (
      typeof avatar_base64 !== "string" ||
      !avatar_base64.startsWith("data:image/") ||
      avatar_base64.length > 900_000
    ) {
      res.status(400).json({ error: "avatar_base64: data:image/… до 900 КБ" });
      return;
    }
  }

  const ok = setAvatar(telegramId, companyOf(req), avatar_base64 ?? null);
  if (!ok) {
    res.status(404).json({ error: "Профиль не найден" });
    return;
  }

  logger.info("profile: avatar updated", {
    telegramId,
    action: avatar_base64 ? "upload" : "clear",
    bytes: typeof avatar_base64 === "string" ? avatar_base64.length : 0,
  });
  res.json({ ok: true, avatar: avatar_base64 ?? null });
});

/* ---------- Уведомления ---------- */
app.post("/api/v1/notifications/email", requireAuth, async (req, res) => {
  const { to, type, amount, reason } = req.body ?? {};

  if (typeof to !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    res.status(400).json({ error: "Корректный email обязателен" });
    return;
  }

  const message =
    type === "digest"
      ? { ...composeDigestEmail(), to }
      : { ...composeBonusEmail(Number(amount ?? 0), String(reason ?? "Бонус MarketPulse")), to };

  const result = await sendEmail(message);
  logger.info("notification: email", { to, type: type ?? "bonus", channel: result.channel });
  res.status(201).json({ queued: true, channel: result.channel });
});

app.post("/api/v1/notifications/telegram", requireAuth, async (req, res) => {
  const { chat_id, text } = req.body ?? {};
  const chatId = Number(chat_id);
  if (!Number.isFinite(chatId) || typeof text !== "string" || !text.trim()) {
    res.status(400).json({ error: "chat_id и text обязательны" });
    return;
  }
  const channel = await sendTelegram(chatId, text.slice(0, 4_000));
  logger.info("notification: telegram", { chatId, channel });
  res.status(201).json({ queued: true, channel });
});

/* ---------- Админ-панель: планы и команда (ТЗ §10) ---------- */
app.get("/api/v1/admin/team", requireAuth, requireAdmin, (req, res) => {
  const period = readPeriod(req.query.period);
  res.json({ period, entries: getRating(period, companyOf(req)) });
});

app.get("/api/v1/admin/plans", requireAuth, requireAdmin, (req, res) => {
  res.json({ plans: getPlans(companyOf(req)) });
});

app.post("/api/v1/admin/plans", requireAuth, requireAdmin, (req, res) => {
  const { period, clicks, revenue } = req.body ?? {};
  if (!fixedPeriods.includes(period)) {
    res.status(400).json({ error: "period: day | week | month" });
    return;
  }
  const clicksValue = Math.max(0, Math.round(Number(clicks)));
  const revenueValue = Math.max(0, Math.round(Number(revenue)));
  if (!Number.isFinite(clicksValue) || !Number.isFinite(revenueValue)) {
    res.status(400).json({ error: "clicks и revenue должны быть числами" });
    return;
  }

  const plan = setPlan({
    company: companyOf(req),
    period: period as FixedPeriod,
    clicks: clicksValue,
    revenue: revenueValue,
  });
  logger.info("admin: plan updated", { company: plan.company, period, clicks: clicksValue, revenue: revenueValue });
  res.status(201).json({ plan });
});

/** Создание нового маркетолога админом (ТЗ §1.3, §1.1). */
app.post("/api/v1/admin/users", requireAuth, requireAdmin, (req, res) => {
  const { name, position, telegram_id, referral_link } = req.body ?? {};

  const result = createUser({
    name: String(name ?? ""),
    position: typeof position === "string" ? position : undefined,
    telegramId: Number(telegram_id) || undefined,
    referralLink: typeof referral_link === "string" ? referral_link : undefined,
    company: companyOf(req),
  });

  if (!result.ok) {
    res.status(result.error.includes("уже существует") ? 409 : 400).json({ error: result.error });
    return;
  }

  /* Приветственное сообщение от бота (ТЗ §6.1) */
  void sendTelegram(
    result.user.telegramId,
    `👋 Добро пожаловать в MarketPulse, ${result.user.name}!\nДолжность: ${result.user.position}.\nЗаполни профиль и начни следить за своим пульсом маркетинга 💙💚`,
  );

  logger.info("admin: user created", {
    telegramId: result.user.telegramId,
    name: result.user.name,
    position: result.user.position,
    company: companyOf(req),
  });
  res.status(201).json({
    user: {
      telegramId: result.user.telegramId,
      name: result.user.name,
      position: result.user.position,
      referralLink: result.user.referralLink ?? null,
    },
  });
});

/** Удаление маркетолога админом (вместе с его KPI). */
app.delete("/api/v1/admin/users/:id", requireAuth, requireAdmin, (req, res) => {
  const telegramId = Number(req.params.id);
  if (!Number.isFinite(telegramId) || telegramId <= 0) {
    res.status(400).json({ error: "Некорректный id" });
    return;
  }

  const user = deleteUser(telegramId, companyOf(req));
  if (!user) {
    res.status(404).json({ error: "Маркетолог не найден" });
    return;
  }

  logger.info("admin: user deleted", {
    telegramId,
    name: user.name,
    company: companyOf(req),
  });
  res.json({ ok: true, telegramId });
});

/* ---------- Статика мини-аппа (прод-режим: Express отдаёт dist/) ----------
   В dev фронт поднимает Vite (отдельный порт, прокси /api → сюда),
   в прод (Railway и т.п.) оба живут в одном origin — относительные
   пути /api работают без дополнительной настройки. */
const distDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../dist",
);

if (fs.existsSync(path.join(distDir, "index.html"))) {
  app.use(express.static(distDir));
  /* SPA-fallback: любой GET вне /api → index.html (роутинг HashRouter) */
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.join(distDir, "index.html"));
  });
}

/* ---------- 404 и обработка ошибок ---------- */
app.use((_req, res) => {
  res.status(404).json({ error: "Маршрут не найден" });
});
app.use(errorHandler);
