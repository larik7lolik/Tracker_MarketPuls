/**
 * Thin wrapper around the official Telegram Web App SDK
 * (https://telegram.org/js/telegram-web-app.js — подключён в index.html).
 * Fallback на демо-режим при открытии в обычном браузере.
 */

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

export interface TelegramWebApp {
  ready(): void;
  expand(): void;
  close?(): void;
  colorScheme?: "light" | "dark";
  themeParams?: Record<string, string>;
  /** Подписанная Telegram строка initData (пусто вне мини-аппа). */
  initData?: string;
  initDataUnsafe?: { user?: TelegramUser };
  HapticFeedback?: {
    impactOccurred(style: "light" | "medium" | "heavy"): void;
    notificationOccurred(type: "error" | "success" | "warning"): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export const tg: TelegramWebApp | undefined =
  typeof window !== "undefined" ? window.Telegram?.WebApp : undefined;

/** Инициализация SDK: сообщаем Telegram, что приложение готово. */
export function initTelegram(): void {
  tg?.ready();
  tg?.expand();
}

/** Подписанная строка initData для авторизации на сервере ("" вне Telegram). */
export function getInitData(): string {
  return tg?.initData ?? "";
}

/** Тактильный отклик (если доступен) — не падаем в демо-режиме. */
export function haptic(type: "success" | "warning" | "error" = "success"): void {
  tg?.HapticFeedback?.notificationOccurred(type);
}

/** Пользователь Telegram или демо-пользователь для разработки в браузере. */
export function resolveTelegramUser(): TelegramUser {
  return (
    tg?.initDataUnsafe?.user ?? {
      id: 884213675,
      first_name: "Алексей",
      last_name: "Смирнов",
      username: "alex_marketer",
    }
  );
}
