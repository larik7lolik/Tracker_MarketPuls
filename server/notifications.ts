/**
 * E-mail уведомления (ТЗ §6.2: «Email — опционально»).
 *
 * SMTP настраивается через переменные окружения (см. .env.example).
 * Без SMTP письма печатаются в лог — удобно для демо и разработки.
 */
import nodemailer from "nodemailer";
import { getRating } from "./store";

const smtpHost = process.env.SMTP_HOST;
const transport = smtpHost
  ? nodemailer.createTransport({
      host: smtpHost,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: Number(process.env.SMTP_PORT ?? 587) === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    })
  : null;

const from = process.env.SMTP_FROM ?? "MarketPulse <no-reply@marketpulse.app>";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export type EmailChannel = "smtp" | "console";

/** Отправка письма: SMTP либо вывод в консоль (fallback). */
export async function sendEmail(message: EmailMessage): Promise<{ ok: boolean; channel: EmailChannel }> {
  if (transport) {
    try {
      await transport.sendMail({ from, ...message });
      return { ok: true, channel: "smtp" };
    } catch (error) {
      console.warn("⚠️  SMTP ошибка, письмо ушло в консоль:", (error as Error).message);
    }
  }

  const line = "─".repeat(56);
  console.log(
    `\n[email:console] ${line}\n→ ${message.to}\n  ${message.subject}\n${message.text
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n")}\n${line}\n`,
  );
  return { ok: true, channel: "console" };
}

/* ---------- Шаблоны писем (тон брендбука: дружелюбно, мотивирующе) ---------- */

export function composeBonusEmail(amount: number, reason: string): EmailMessage {
  return {
    to: process.env.MP_NOTIFY_EMAIL ?? "team@marketpulse.demo",
    subject: `💰 +${amount.toLocaleString("ru-RU")} ₽ — бонус MarketPulse`,
    text: [
      `Отличная работа! Ты получил ${amount.toLocaleString("ru-RU")} ₽ бонуса.`,
      `Причина: ${reason}`,
      "",
      "Твой пульс маркетинга, MarketPulse 💙💚",
    ].join("\n"),
  };
}

export function composeDigestEmail(): EmailMessage {
  const rating = getRating("week");
  const top = rating.slice(0, 3);
  const lines = top.map((r) => `${r.rank}. ${r.name} — ${r.xp} XP (${r.revenue.toLocaleString("ru-RU")} ₽)`);

  return {
    to: process.env.MP_DIGEST_EMAIL ?? "team@marketpulse.demo",
    subject: "📊 Еженедельная сводка MarketPulse",
    text: [
      "Привет! Итоги недели по KPI команды:",
      "",
      ...lines,
      "",
      `Всего маркетологов в рейтинге: ${rating.length}`,
      "Продолжай в том же темпе — это твой пульс маркетинга 🔥",
    ].join("\n"),
  };
}

/**
 * Еженедельная сводка: каждый понедельник в 09:00 (ТЗ §6.1).
 * Планировщик не блокирует выход процесса.
 */
export function scheduleWeeklyDigest(): NodeJS.Timeout {
  const timer = setInterval(
    () => {
      const now = new Date();
      if (now.getDay() === 1 && now.getHours() === 9) {
        void sendEmail(composeDigestEmail()).then(({ channel }) =>
          console.log(`📬 Еженедельная сводка отправлена (${channel})`),
        );
      }
    },
    60 * 60 * 1000,
  );
  timer.unref();
  return timer;
}
