/** Точка входа API-сервера MarketPulse. */
import "dotenv/config"; // первым: читает .env до инициализации остальных модулей
import { app } from "./app";
import { scheduleBackups } from "./backup";
import { initDatabase, loadEvents, loadPlans, loadUsers } from "./db/postgres";
import { initRedis } from "./db/redis";
import { scheduleWeeklyDigest } from "./notifications";
import { restoreState } from "./store";

const port = Number(process.env.PORT ?? 3001);

async function bootstrap(): Promise<void> {
  /* Хранилище: PostgreSQL (если доступен) → иначе in-memory */
  const dbReady = await initDatabase();
  if (dbReady) {
    try {
      const [events, users, planRows] = await Promise.all([
        loadEvents(),
        loadUsers(),
        loadPlans(),
      ]);
      restoreState(events, users, planRows);
    } catch (error) {
      console.warn("⚠️  Не удалось восстановить состояние из PG:", (error as Error).message);
    }
  }

  /* Кэш рейтинга: Redis → иначе in-memory */
  await initRedis();

  /* Еженедельная сводка: понедельник 09:00 (ТЗ §6.1) */
  scheduleWeeklyDigest();

  /* Ежедневные бэкапы в 03:00 (ТЗ §10) */
  scheduleBackups();

  app.listen(port, () => {
    console.log(`✅ MarketPulse API: http://localhost:${port}/api/v1`);
    console.log(`   Health:  GET  /api/v1/health`);
    console.log(`   Webhook: POST /api/v1/external/kpi  (Bearer ${process.env.MP_API_TOKEN ?? "dev-token"})`);
    console.log(`   Admin:   /api/v1/admin/*  (X-Admin-Token: ${process.env.MP_ADMIN_TOKEN ?? "admin-dev-token"})`);
    console.log(`   Rate limits: api 300/min · webhook 120/min · auth 10/min`);
  });
}

void bootstrap();
