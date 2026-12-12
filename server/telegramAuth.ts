/**
 * Авторизация через Telegram Mini Apps: проверка подписи initData.
 * Алгоритм с https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 *
 * 1. secret_key = HMAC_SHA256(key="WebAppData", message=bot_token)
 * 2. hash      = HMAC_SHA256(key=secret_key, message=data_check_string)
 *
 * data_check_string — все поля initData (кроме hash), отсортированные
 * по ключу, в формате key=value, разделённые "\n".
 *
 * Без MP_BOT_TOKEN подпись проверить невозможно → демо-режим (warning в лог).
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const botToken = process.env.MP_BOT_TOKEN ?? "";
/** Максимальный возраст initData — защита от повторного использования. */
const MAX_AUTH_AGE_SEC = 24 * 3600;

export interface TelegramLoginUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

export type InitDataResult =
  | { ok: true; user: TelegramLoginUser; demo: boolean }
  | { ok: false; error: string };

/** Подпись initData проверяется строго, только если задан MP_BOT_TOKEN. */
export function telegramAuthMode(): "hmac" | "demo" {
  return botToken ? "hmac" : "demo";
}

export function validateInitData(initData: string): InitDataResult {
  if (!initData.trim()) return { ok: false, error: "init_data пуст" };

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return { ok: false, error: "hash отсутствует в init_data" };

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, error: "auth_date отсутствует в init_data" };
  }
  const age = Math.floor(Date.now() / 1000) - authDate;
  if (age > MAX_AUTH_AGE_SEC) return { ok: false, error: "init_data устарел" };

  const demo = !botToken;
  if (!demo) {
    params.delete("hash");
    const dataCheckString = [...params.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, value]) => `${key}=${value}`)
      .join("\n");

    const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
    const expected = createHmac("sha256", secretKey).update(dataCheckString).digest();

    let provided: Buffer;
    try {
      provided = Buffer.from(hash, "hex");
    } catch {
      return { ok: false, error: "hash: невалидный hex" };
    }
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      return { ok: false, error: "Подпись init_data неверна" };
    }
  }

  const userRaw = params.get("user");
  if (!userRaw) return { ok: false, error: "user отсутствует в init_data" };

  let user: TelegramLoginUser;
  try {
    user = JSON.parse(userRaw) as TelegramLoginUser;
  } catch {
    return { ok: false, error: "user: невалидный JSON" };
  }
  if (!user || typeof user.id !== "number" || !user.first_name) {
    return { ok: false, error: "user: нет id или first_name" };
  }

  return { ok: true, user, demo };
}
