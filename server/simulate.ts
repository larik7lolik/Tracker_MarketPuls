/**
 * Симулятор внешней системы: шлёт события переходов и оплат
 * на webhook MarketPulse (демонстрация автосбора данных, ТЗ §5.1).
 *
 * Запуск:  npm run server:simulate   (сервер должен быть запущен)
 */
import "dotenv/config";

const API = process.env.MP_API_URL ?? "http://localhost:3001";
const TOKEN = process.env.MP_API_TOKEN ?? "dev-token";
const TELEGRAM_ID = Number(process.env.MP_TELEGRAM_ID ?? 884213675);

interface WebhookPayload {
  referral_link: string;
  telegram_id: number;
  event_type: "click" | "payment" | "revenue";
  amount?: number;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

async function send(event: WebhookPayload): Promise<void> {
  const res = await fetch(`${API}/api/v1/external/kpi`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TOKEN}`,
    },
    body: JSON.stringify(event),
  });
  const body = await res.json();
  console.log(
    `→ ${event.event_type.padEnd(7)} ${event.amount ? `${event.amount} ₽` : ""}`.padEnd(24),
    res.status,
    JSON.stringify(body),
  );
}

async function main(): Promise<void> {
  console.log(`📡 Симуляция внешней системы → ${API}/api/v1/external/kpi\n`);

  // 20 переходов по реферальной ссылке
  for (let i = 0; i < 20; i += 1) {
    await send({
      referral_link: "https://example.com/?ref=alex_2026",
      telegram_id: TELEGRAM_ID,
      event_type: "click",
      timestamp: new Date().toISOString(),
      metadata: { client_name: "Тестовый клиент", product: "Курс по маркетингу" },
    });
    await new Promise((r) => setTimeout(r, 150));
  }

  // 2 оплаты
  for (const amount of [5_000, 12_500]) {
    await send({
      referral_link: "https://example.com/?ref=alex_2026",
      telegram_id: TELEGRAM_ID,
      event_type: "payment",
      amount,
      timestamp: new Date().toISOString(),
      metadata: { client_name: "Иван Иванов", product: "Курс по маркетингу" },
    });
    await new Promise((r) => setTimeout(r, 200));
  }

  // Итоги
  const kpi = await fetch(
    `${API}/api/v1/kpi?telegram_id=${TELEGRAM_ID}&period=week`,
    { headers: { Authorization: `Bearer ${TOKEN}` } },
  ).then((r) => r.json());
  const rating = await fetch(`${API}/api/v1/rating?period=week`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  }).then((r) => r.json());

  console.log("\n📊 KPI за неделю:", JSON.stringify(kpi, null, 2));
  const me = rating.entries?.find((e: { telegramId: number }) => e.telegramId === TELEGRAM_ID);
  console.log(`🏆 Позиция в рейтинге: #${me?.rank} (${me?.xp} XP)`);
}

main().catch((err) => {
  console.error("❌ Ошибка симуляции:", err.message);
  console.error("   Убедитесь, что API-сервер запущен: npm run server");
  process.exit(1);
});
