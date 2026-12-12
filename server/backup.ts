/**
 * Ежедневные бэкапы (ТЗ §10: «Бэкапы БД ежедневно»).
 *
 * - с MP_PG_DUMP_BIN + DATABASE_URL → логический дамп pg_dump (.dump)
 * - иначе → JSON-снимок текущего состояния (in-memory / demo)
 * Хранятся последние 7 бэкапов. Запуск ежедневно в 03:00.
 */
import { spawn } from "node:child_process";
import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import * as db from "./db/postgres";
import { logger } from "./logger";
import { snapshot } from "./store";

const BACKUP_DIR = process.env.MP_BACKUP_DIR ?? "backups";
const KEEP = 7;

async function cleanup(): Promise<void> {
  try {
    const files = (await readdir(BACKUP_DIR))
      .filter((f) => f.startsWith("marketpulse-"))
      .sort();
    const excess = files.slice(0, Math.max(0, files.length - KEEP));
    await Promise.all(excess.map((f) => unlink(path.join(BACKUP_DIR, f))));
  } catch {
    /* каталога ещё нет — нечего чистить */
  }
}

/** Создать бэкап. Возвращает путь к файлу или null при ошибке. */
export async function runBackup(): Promise<string | null> {
  const date = new Date().toISOString().slice(0, 10);
  try {
    await mkdir(BACKUP_DIR, { recursive: true });

    const dumpBin = process.env.MP_PG_DUMP_BIN;
    if (db.pgConfigured && dumpBin && process.env.DATABASE_URL) {
      const file = path.join(BACKUP_DIR, `marketpulse-${date}.dump`);
      await new Promise<void>((resolve, reject) => {
        const child = spawn(
          dumpBin,
          ["-Fc", "-f", file, process.env.DATABASE_URL as string],
          { stdio: "inherit" },
        );
        child.on("error", reject);
        child.on("exit", (code) =>
          code === 0 ? resolve() : reject(new Error(`pg_dump exit ${code}`)),
        );
      });
      logger.info("backup: pg_dump готов", { file });
      await cleanup();
      return file;
    }

    const file = path.join(BACKUP_DIR, `marketpulse-${date}.json`);
    await writeFile(file, JSON.stringify(snapshot(), null, 2), "utf8");
    logger.info("backup: JSON-снимок готов", { file });
    await cleanup();
    return file;
  } catch (error) {
    logger.error("backup: ошибка", { error: (error as Error).message });
    return null;
  }
}

/** Планировщик: ежедневно в 03:00 (не блокирует выход процесса). */
export function scheduleBackups(): NodeJS.Timeout {
  let lastRunDay = "";

  const timer = setInterval(
    () => {
      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      if (now.getHours() === 3 && lastRunDay !== today) {
        lastRunDay = today;
        void runBackup();
      }
    },
    60 * 60 * 1000,
  );
  timer.unref();
  return timer;
}
