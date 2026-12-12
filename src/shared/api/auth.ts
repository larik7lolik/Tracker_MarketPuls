/**
 * Авторизация через Telegram: initData → JWT на сервере.
 * Токен живёт в памяти + localStorage (24 ч), после чего происходит ре-вход.
 * Вне Telegram (обычный браузер) используется dev-token — демо-режим.
 */
import { getInitData } from "./telegram";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3001";
const TOKEN_KEY = "mp-jwt";
const FALLBACK_TOKEN = import.meta.env.VITE_API_TOKEN ?? "dev-token";
const TIMEOUT_MS = 2500;

let token: string | null = localStorage.getItem(TOKEN_KEY);
/** true — вход через Telegram подтверждён сервером; false — демо-режим. */
let telegramAuthed = false;

/** Bearer-токен для всех запросов API (JWT после входа, иначе dev-token). */
export function authToken(): string {
  return token ?? FALLBACK_TOKEN;
}

export function isTelegramAuthed(): boolean {
  return telegramAuthed;
}

/**
 * Тихий вход при старте приложения.
 * true — JWT получен; false — вне Telegram или сервер недоступен (демо).
 */
export async function loginWithTelegram(): Promise<boolean> {
  const init_data = getInitData();
  if (!init_data) {
    telegramAuthed = false;
    return false;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/api/v1/auth/telegram`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ init_data }),
    });
    if (!res.ok) {
      if (res.status === 401) clearToken();
      return false;
    }
    const data = (await res.json()) as { access_token?: string };
    if (typeof data.access_token !== "string") return false;

    token = data.access_token;
    telegramAuthed = true;
    localStorage.setItem(TOKEN_KEY, token);
    return true;
  } catch {
    /* Сеть недоступна — оставляем прежний токен (если был) */
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Выход: сбрасываем JWT (Telegram SDK close() не обязателен). */
export function logout(): void {
  clearToken();
  telegramAuthed = false;
}

function clearToken(): void {
  token = null;
  localStorage.removeItem(TOKEN_KEY);
}
