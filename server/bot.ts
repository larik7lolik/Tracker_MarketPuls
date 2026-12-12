/**
 * Telegram-бот: пуш-уведомления о событиях (ТЗ §6.1, §6.2
 * «Telegram-сообщения от бота»).
 *
 * Токен задаётся через MP_BOT_TOKEN; без него сообщения печатаются
 * в консоль (демо-режим).
 */

const token = process.env.MP_BOT_TOKEN;

export type NotifyChannel = "telegram" | "console";

const LEVELS: Array<{ minXp: number; name: string; icon: string }> = [
  { minXp: 0, name: "Новичок", icon: "🌱" },
  { minXp: 100, name: "Активный", icon: "⚡" },
  { minXp: 500, name: "Профессионал", icon: "🎯" },
  { minXp: 1_500, name: "Эксперт", icon: "💎" },
  { minXp: 3_000, name: "Лидер", icon: "🏆" },
];

export function levelForXp(xp: number): (typeof LEVELS)[number] {
  let current = LEVELS[0];
  for (const level of LEVELS) if (xp >= level.minXp) current = level;
  return current;
}

/** Отправка сообщения пользователю бота (chat_id = telegram_id). */
export async function sendTelegram(
  chatId: number,
  text: string,
): Promise<NotifyChannel> {
  if (!token) {
    console.log(`[tg:console] → ${chatId}: ${text.replace(/\n/g, " | ")}`);
    return "console";
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return "telegram";
  } catch (error) {
    console.warn(`[tg] не удалось отправить ${chatId}:`, (error as Error).message);
    console.log(`[tg:console-fallback] → ${chatId}: ${text.replace(/\n/g, " | ")}`);
    return "console";
  }
}

export interface EventNotifyInput {
  telegramId: number;
  eventType: "click" | "payment" | "revenue";
  amount: number;
  xpBefore: number;
  xpAfter: number;
}

/**
 * Уведомления по событию: оплата → пуш с суммой,
 * переход уровня → поздравление (ТЗ §6.1).
 */
export async function notifyOnEvent(input: EventNotifyInput): Promise<void> {
  const { telegramId, eventType, amount, xpBefore, xpAfter } = input;

  if (eventType === "payment" && amount > 0) {
    await sendTelegram(
      telegramId,
      `💰 Новая оплата!\n+${amount.toLocaleString("ru-RU")} ₽ зачислены в твою выручку.\nТвой пульс маркетинга бьётся сильнее 🔥`,
    );
  }

  const before = levelForXp(xpBefore);
  const after = levelForXp(xpAfter);
  if (after.minXp > before.minXp) {
    await sendTelegram(
      telegramId,
      `🚀 Поздравляем! Ты перешёл на уровень «${after.name}» ${after.icon}\nНаграда уже ждёт в разделе «Бонусы»!`,
    );
  }
}
