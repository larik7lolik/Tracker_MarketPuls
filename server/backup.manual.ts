/** Ручной запуск бэкапа: npm run backup */
import "dotenv/config";
import { runBackup } from "./backup";

void runBackup().then((file) => {
  if (file) console.log(`✅ Бэкап создан: ${file}`);
  else {
    console.error("❌ Бэкап не создан");
    process.exitCode = 1;
  }
});
