# MarketPulse — Telegram Mini App 📊

> «Твой пульс маркетинга» — трекер KPI для маркетологов.

MVP-приложение по ТЗ (`info/tz.txt`) и брендбуку (`info/brandbook.txt`).

## Стек

- **React 19 + TypeScript + Vite 6**
- **Tailwind CSS v4** (токены из брендбука через `@theme`)
- **React Router 7** (HashRouter — для Telegram WebView)
- **Recharts** — графики KPI
- **Telegram Web App SDK** (официальный скрипт)

## Запуск

```bash
npm install
npm run dev            # frontend: http://localhost:5173
npm run server         # backend:  http://localhost:3001 (в отдельном терминале)
npm run server:simulate # симуляция webhook-событий внешней системы
npm run build          # production-сборка в dist/
npm run preview        # предпросмотр сборки
```

> В обычном браузере приложение работает в демо-режиме: пользователь подставляется
> автоматически. Если API-сервер запущен — профиль показывает «online», рейтинг
> берётся живьём с сервера; иначе фронтенд работает на моковых данных.

## Деплой (Railway)

| | |
|---|---|
| Приложение (прод) | https://marketpulse-production-2a7b0edf.up.railway.app |
| Мини-апп в Telegram | https://t.me/marketpluse_kpi_bot/marketpulse |
| Дашборд | https://railway.com/project/092276f4-119d-4153-9ad3-ac41998cf4e9 |

Один сервис отдаёт и API, и фронт: Express раздаёт собранный `dist/`
(см. `server/app.ts`), относительные пути `/api` работают в одном origin.

**Сборка** (`nixpacks.toml`): `npm ci --include=dev` → `npm run build`
(`tsc && vite build`) → `npm start` (`tsx server/index.ts`).

**Авто-деплой**: сервис подключён к GitHub-репозиторию
`larik7lolik/Tracker_MarketPuls`, ветка `main` — каждый push запускает
новый деплой.

Ручной деплой:

```powershell
& ".tools\railway\node_modules\.bin\railway.cmd" up --ci --service marketpulse
```

**Переменные окружения** (задаются в дашборде Railway, не в `.env`):
`MP_BOT_TOKEN` (обязательно — включает HMAC-валидацию initData),
`MP_API_TOKEN`, `MP_ADMIN_TOKEN`, `MP_JWT_SECRET` (случайная строка),
`DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (ссылка на сервис Postgres
в том же окружении).

**Хранилище**: сервис **Postgres** в проекте Railway → схема создаётся
автоматически при старте (`server/db/postgres.ts`), данные переживают
рестарты и редеплои. Без `DATABASE_URL` (локальная разработка) приложение
автоматически падает обратно на in-memory хранилище.

Кэш рейтинга и rate-limit — in-memory (`cache: "memory"`); Redis
не обязателен, пока сервис один.

## Структура

```
src/
├── app/            # App (роутер, splash-гейт), store (контекст состояния)
├── pages/          # 6 экранов: Dashboard, KPI, Bonuses, Level, Profile, Rating
├── widgets/        # header (логотип), layout, bottom-tabs, splash
├── features/       # manual-input — ручной ввод KPI (ТЗ §8)
├── entities/       # types, mocks (моковые данные по ТЗ)
├── shared/
│   ├── api/        # telegram.ts (WebApp SDK), client.ts (REST API)
│   ├── lib/        # format (₽/%), level (расчёт уровня), cn
│   ├── styles/     # global.css — дизайн-токены брендбука
│   └── ui/         # Card, Button, Badge, Progress, Switch, иконки
└── assets/         # logo.png

server/              # REST API + webhook (ТЗ §5, «Этап 2»)
├── app.ts           # маршруты Express
├── auth.ts          # JWT (HS256, expiration) + статический токен
├── store.ts         # агрегация событий, KPI за периоды, рейтинг
├── seed.ts          # начальные данные команды
├── index.ts         # точка входа
└── simulate.ts      # симулятор внешней системы (GetCourse, CRM…)
```

## Дизайн-токены (брендбук)

| Токен | Значение | Назначение |
|-------|----------|------------|
| `primary` | `#2563EB` | Primary Blue |
| `growth` | `#10B981` | Growth Green / Success |
| `background` | `#F9FAFB` | фон (светлая тема) |
| `ink` | `#1F2937` | текст |
| `warning` / `danger` / `info` | `#F59E0B` / `#EF4444` / `#3B82F6` | статусы |

Шрифт — Inter (заголовки Bold, KPI-цифры ExtraBold), скругление карточек — 12px.
Тёмная тема: класс `.dark` переопределяет семантические токены.

## REST API и webhook (ТЗ §5, фаза 2)

| Метод | Маршрут | Назначение |
|-------|---------|------------|
| `POST` | `/api/v1/external/kpi` | **Webhook** внешних систем (GetCourse, CRM, ZennoPoster) |
| `GET` | `/api/v1/kpi?telegram_id&period` | KPI маркетолога: итоги, `prev` (прошлый период), `series` (точки графика), `plan` |
| `POST` | `/api/v1/kpi` | Ручной ввод данных (`count` — количество событий, `amount` — сумма ₽) |
| `GET` | `/api/v1/rating?period` | Рейтинг команды |
| `GET` | `/api/v1/users/:id/profile` | Профиль (маппинг ссылка ↔ Telegram ID) |
| `POST` | `/api/v1/auth/token` | Выдача JWT (HS256, 1 час) |
| `POST` | `/api/v1/auth/telegram` | **Вход через Telegram**: initData → JWT (24 ч) |
| `POST` | `/api/v1/notifications/email` | E-mail: бонус / еженедельная сводка |
| `POST` | `/api/v1/notifications/telegram` | Пуш от бота в чат |
| `GET` | `/api/v1/admin/team` | [admin] KPI команды за период |
| `GET/POST` | `/api/v1/admin/plans` | [admin] планы KPI (ТЗ §10) |
| `GET` | `/api/v1/health` | Статус сервиса, БД и кэша |

Произвольный период: `GET /api/v1/kpi?telegram_id=123&from=2026-11-25&to=2026-12-05`.
Multi-tenant: заголовок `X-Company-Id` (по умолчанию `default`).
Админ-доступ: `X-Admin-Token` (JWT не даёт админ-доступ — только 403).

Ответ `GET /api/v1/kpi` — источник данных для экранов «Дашборд» и «KPI подробно»:

```json
{
  "clicks": 1248, "uniqueClicks": 973, "payments": 34, "revenue": 186400,
  "conversion": 2.72, "avgCheck": 5482, "xp": 1180,
  "prev": { "clicks": 1014, "uniqueClicks": 791, "payments": 30, "revenue": 161500 },
  "plan": { "period": "week", "clicks": 1500, "revenue": 250000 },
  "series": [ { "date": "2026-12-07", "label": "Пн", "clicks": 168, "payments": 4, "revenue": 21400 } ]
}
```

`series` всегда суммируется в итоги периода; для «Сегодня» точки почасовые,
для недели — по дням (Пн…Вс), для месяца — по неделям, для произвольного
периода — по дням (ДД.ММ).

Формат webhook — из ТЗ §5.1:

```json
{
  "referral_link": "https://example.com/?ref=123",
  "telegram_id": 123456789,
  "event_type": "payment",
  "amount": 5000,
  "timestamp": "2026-12-11T10:30:00Z",
  "metadata": { "client_name": "Иван Иванов", "product": "Курс по маркетингу" }
}
```

Авторизация: `Authorization: Bearer dev-token` (или JWT). Вход через Telegram:
мини-апп отправляет подписанный `init_data` → сервер проверяет HMAC-SHA256
(секрет `HMAC("WebAppData", MP_BOT_TOKEN)`) и выдаёт JWT на 24 часа. Первый
вход автоматически создаёт профиль (должность «Стажёр-маркетолог»), компания
берётся из JWT — подделать заголовком `X-Company-Id` нельзя. Без `MP_BOT_TOKEN`
работает демо-режим (поля `telegram_auth: demo` в `/health`). JWT не даёт
админ-доступ — для него нужен `X-Admin-Token`.
XP начисляется по правилам ТЗ §4.2 автоматически. Хранилище — in-memory
(в production заменяется на PostgreSQL, см. `.env.example`).

## MVP-функционал (ТЗ §8)

- ✅ Вход через Telegram (валидация initData, JWT, автосоздание профиля; демо-режим в браузере)
- ✅ Профиль с должностью и Telegram ID
- ✅ KPI: переходы, оплаты, выручка, конверсия, средний чек
- ✅ Фильтры периодов: сегодня / неделя / месяц
- ✅ Система 5 уровней с XP и прогресс-барами
- ✅ Бонусы: баланс, история, блокировки, условия
- ✅ Ручной ввод данных (тест) → мгновенный пересчёт KPI и XP
- ✅ Уведомления-тосты + колокольчик в шапке
- ✅ Светлая/тёмная тема, логотип в шапке и на splash-экране

## Фаза 2 (ТЗ §9) — реализовано

- ✅ Экран «Рейтинг»: топ-3 пьедестал, позиция пользователя, фильтр периодов,
  живые данные с API (fallback на моки)
- ✅ REST API (Express) + webhook приём данных от внешних систем
- ✅ JWT с expiration + статический токен интеграции
- ✅ Автоматический сбор данных: агрегация событий → KPI → рейтинг
- ✅ Симулятор внешней системы (`npm run server:simulate`)
- ✅ Индикатор статуса API в профиле

## Фаза 3 (ТЗ §10, §6.2) — реализовано

- ✅ **Произвольный период** (ТЗ §2.3): чип «Период» на экране KPI → выбор
  дат «С/По», свои итоги, сравнение с предыдущим окном, план × дни
- ✅ **PostgreSQL** (ТЗ §3): схема `users` + `kpi_events`, события дублируются
  в БД и восстанавливаются при старте; без `DATABASE_URL` — in-memory
- ✅ **Redis** (ТЗ §3): кэш рейтинга (TTL 60 с); без `REDIS_URL` — in-memory
  кэш с тем же API
- ✅ **Rate limiting** (ТЗ §10): api 300/мин · webhook 120/мин · auth 10/мин,
  заголовки `X-RateLimit-*`, ответ 429 с `Retry-After`
- ✅ **E-mail уведомления** (ТЗ §6.2): SMTP через nodemailer, fallback — вывод
  в консоль; шаблоны бонуса и еженедельной сводки в тоне брендбука
- ✅ **Еженедельная сводка** (ТЗ §6.1): понедельник 09:00, планировщик с `unref`
- ✅ Health-report: storage (postgresql/memory) + cache (redis/memory)

## Фаза 4 (ТЗ §6, §10) — реализовано

- ✅ **Telegram-бот пушами** (`server/bot.ts`): оплата → сообщение с суммой,
  переход уровня → поздравление (ТЗ §6.1); `MP_BOT_TOKEN`, fallback — консоль;
  ручной пуш `POST /api/v1/notifications/telegram`
- ✅ **Админ-панель** (экран «⚙️ Админ-панель» в профиле): планы KPI
  (день/неделя/месяц: переходы + выручка), таблица команды с live-данными;
  API `GET/POST /api/v1/admin/plans`, `GET /api/v1/admin/team`
- ✅ **Multi-tenant** (ТЗ §10): изоляция по `X-Company-Id`
  (пользователи, события, рейтинги, планы); событие webhook может нести
  `company_id` — проверено: команда «default» (10) и «acme» (1) не пересекаются
- ✅ **Бэкапы ежедневно в 03:00** (ТЗ §10): `pg_dump` (если задан
  `MP_PG_DUMP_BIN`) либо JSON-снимок; хранится 7 последних; ручной запуск —
  `npm run backup`
- ✅ **Логирование** (ТЗ §10): структурные логи запросов (метод, статус, мс),
  `errorHandler` → 500, журналы admin-операций

## Не в MVP (фаза 5)

Вебхук-подтверждения внешних систем (retry/backoff), расширенные роли
админов (RBAC), real-time обновления через WebSocket, e-mail дайджест
по каждому маркетологу, мультиязычность.
