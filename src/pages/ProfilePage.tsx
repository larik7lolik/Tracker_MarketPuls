import { useEffect, useState, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "@/app/store";
import { fetchHealth } from "@/shared/api/client";
import { fileToAvatarDataUrl } from "@/shared/lib/image";
import { getLevelInfo } from "@/shared/lib/level";
import { cn } from "@/shared/lib/cn";
import { Badge, Button } from "@/shared/ui/Button";
import { Card, SectionTitle } from "@/shared/ui/Card";
import { Switch } from "@/shared/ui/Progress";
import {
  IconCamera,
  IconChevronRight,
  IconLink,
  IconLogout,
  IconMoon,
  IconPlus,
  IconSun,
} from "@/shared/ui/icons";
import { haptic } from "@/shared/api/telegram";

const notificationSettings = [
  { id: "bonus", label: "Начисление бонусов", default: true },
  { id: "level", label: "Новый уровень", default: true },
  { id: "plan", label: "Выполнение плана", default: true },
  { id: "digest", label: "Еженедельная сводка", default: false },
  { id: "email", label: "Email-уведомления", default: false },
];

/** Экран 5: Профиль — ТЗ §7 (данные, должность, ссылки, настройки). */
export function ProfilePage() {
  const navigate = useNavigate();
  const { user, avatar, setAvatar, xp, refLinks, addRefLink, theme, toggleTheme, notify, telegramAuthed } = useApp();
  const level = getLevelInfo(xp);

  /* Приоритет фото: загруженное → Telegram → инициалы */
  const photo = avatar ?? user.photoUrl ?? null;

  const handleAvatarFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // можно выбрать тот же файл повторно
    if (!file) return;
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      setAvatar(dataUrl);
      notify("✅ Фото профиля обновлено!");
    } catch (error) {
      notify(`⚠️ ${(error as Error).message}`, "info");
    }
  };

  const [settings, setSettings] = useState<Record<string, boolean>>(
    Object.fromEntries(notificationSettings.map((s) => [s.id, s.default])),
  );
  const [newLink, setNewLink] = useState("");
  const [linkSource, setLinkSource] = useState("");
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);

  /* Проверяем доступность REST API (ТЗ §5) */
  useEffect(() => {
    let cancelled = false;
    fetchHealth().then((ok) => {
      if (!cancelled) setApiOnline(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const initials = `${user.firstName[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase();
  const joined = new Date(user.joinedAt).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const submitLink = () => {
    const url = newLink.trim();
    if (!url) return;
    addRefLink(url, linkSource.trim());
    setNewLink("");
    setLinkSource("");
    haptic("success");
  };

  return (
    <div className="animate-fade-in">
      <h1 className="text-xl font-bold text-ink">Профиль</h1>

      {/* Личные данные */}
      <Card className="mt-4 flex items-center gap-4">
        <div className="relative shrink-0">
          <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-growth text-lg font-extrabold text-white">
            {photo ? (
              <img
                src={photo}
                alt={`${user.firstName} ${user.lastName ?? ""}`}
                className="h-full w-full object-cover"
                draggable={false}
              />
            ) : (
              initials
            )}
          </span>
          <label
            className="absolute -bottom-0.5 -right-0.5 cursor-pointer rounded-full border-2 border-card bg-primary p-1.5 text-white shadow-soft transition-transform duration-150 hover:bg-primary-strong active:scale-90"
            title="Загрузить фото"
          >
            <IconCamera width={13} height={13} strokeWidth={2.2} />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarFile}
            />
          </label>
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold text-ink">
            {user.firstName} {user.lastName}
          </p>
          <p className="truncate text-sm text-muted">@{user.username ?? "—"}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Badge tone="primary">{user.position}</Badge>
            <Badge tone="growth">{level.current.icon} {level.current.name}</Badge>
          </div>
        </div>
      </Card>

      {avatar && (
        <button
          type="button"
          onClick={() => {
            setAvatar(null);
            notify("🗑️ Загруженное фото удалено — вернулось фото Telegram", "info");
          }}
          className="mt-2 text-xs font-medium text-danger transition-colors hover:underline"
        >
          Удалить загруженное фото
        </button>
      )}

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Card className="py-3">
          <p className="text-xs text-muted">Telegram ID</p>
          <p className="kpi-number mt-0.5 text-sm text-ink">{user.id}</p>
        </Card>
        <Card className="py-3">
          <p className="text-xs text-muted">В команде с</p>
          <p className="mt-0.5 text-sm font-semibold text-ink">{joined}</p>
        </Card>
      </div>

      {/* Реферальные ссылки (модуль 5) */}
      <SectionTitle
        action={<span className="text-[11px] text-muted">маппинг: ссылка ↔ Telegram ID</span>}
      >
        Мои реферальные ссылки
      </SectionTitle>
      <div className="space-y-2.5">
        {refLinks.map((link) => (
          <Card key={link.id} className="flex items-center gap-3 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-card bg-info/10 text-info">
              <IconLink width={17} height={17} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{link.source}</p>
              <p className="truncate text-xs text-muted">{link.url}</p>
            </div>
            <div className="text-right">
              <p className="kpi-number text-sm text-ink">{link.clicks}</p>
              <p className="text-[10px] text-muted">переходов</p>
            </div>
          </Card>
        ))}

        <Card className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Добавить ссылку из внешней системы
          </p>
          <input
            value={linkSource}
            onChange={(e) => setLinkSource(e.target.value)}
            placeholder="Название (например, ZennoPoster)"
            className="w-full rounded-card border border-border bg-background px-3.5 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-muted/60 focus:border-primary"
          />
          <input
            value={newLink}
            onChange={(e) => setNewLink(e.target.value)}
            placeholder="https://example.com/?ref=..."
            inputMode="url"
            className="w-full rounded-card border border-border bg-background px-3.5 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-muted/60 focus:border-primary"
          />
          <Button block variant="secondary" onClick={submitLink} disabled={!newLink.trim()}>
            <IconPlus width={16} height={16} /> Привязать к профилю
          </Button>
        </Card>
      </div>

      {/* Настройки уведомлений */}
      <SectionTitle>Уведомления</SectionTitle>
      <Card className="divide-y divide-border">
        {notificationSettings.map((s) => (
          <div key={s.id} className="flex items-center justify-between py-3">
            <p className="text-sm text-ink">{s.label}</p>
            <Switch
              label={s.label}
              checked={settings[s.id]}
              onChange={(checked) => {
                setSettings((prev) => ({ ...prev, [s.id]: checked }));
                notify(
                  checked
                    ? `🔔 Уведомление «${s.label}» включено`
                    : `🔕 Уведомление «${s.label}» выключено`,
                  "info",
                );
              }}
            />
          </div>
        ))}
      </Card>

      {/* Админ-панель */}
      <SectionTitle>Управление</SectionTitle>
      <Card
        className="flex cursor-pointer items-center gap-3 border-primary/30 bg-primary/5 transition-colors hover:border-primary"
        onClick={() => navigate("/admin")}
        role="link"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card bg-primary/10 text-lg">
          ⚙️
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">Админ-панель</p>
          <p className="text-xs text-muted">Планы KPI и показатели команды</p>
        </div>
        <IconChevronRight className="text-muted" />
      </Card>

      {/* Статус интеграции с API */}
      <SectionTitle>Интеграция</SectionTitle>

      {/* Авторизация через Telegram (ТЗ §9) */}
      <Card className="flex items-center justify-between py-3.5">
        <div className="flex items-center gap-3">
          <span className="text-lg">🔐</span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">Вход через Telegram</p>
            <p className="text-xs text-muted">
              {telegramAuthed === null
                ? "Отправляем подписанный initData…"
                : telegramAuthed
                  ? "JWT подтверждён сервером · действует 24 ч"
                  : "Демо-режим: открыт вне Telegram или API офлайн"}
            </p>
          </div>
        </div>
        <Badge tone={telegramAuthed ? "growth" : "muted"}>
          {telegramAuthed === null ? "…" : telegramAuthed ? "JWT" : "демо"}
        </Badge>
      </Card>

      <Card className="mt-2.5 flex items-center justify-between py-3.5">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "h-2.5 w-2.5 rounded-full",
              apiOnline === null
                ? "animate-pulse bg-muted/40"
                : apiOnline
                  ? "bg-growth"
                  : "bg-warning",
            )}
          />
          <div>
            <p className="text-sm font-medium text-ink">REST API / Webhook</p>
            <p className="text-xs text-muted">
              {apiOnline === null
                ? "Проверяем соединение…"
                : apiOnline
                  ? "Сервер подключён — автосбор данных активен"
                  : "Демо-режим: данные локальные, API офлайн"}
            </p>
          </div>
        </div>
        <Badge tone={apiOnline ? "growth" : "warning"}>
          {apiOnline ? "online" : "offline"}
        </Badge>
      </Card>

      {/* Тема приложения */}
      <SectionTitle>Внешний вид</SectionTitle>
      <Card className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-lg">{theme === "dark" ? "🌙" : "☀️"}</span>
          <div>
            <p className="text-sm font-medium text-ink">
              {theme === "dark" ? "Тёмная тема" : "Светлая тема"}
            </p>
            <p className="text-xs text-muted">Переключатель по твоему вкусу</p>
          </div>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            toggleTheme();
            haptic("success");
          }}
          className="gap-1.5"
        >
          {theme === "dark" ? <IconMoon width={16} height={16} /> : <IconSun width={16} height={16} />}
          {theme === "dark" ? "Тёмная" : "Светлая"}
        </Button>
      </Card>

      {/* Выход */}
      <Button
        variant="danger"
        block
        className="mt-4"
        onClick={() => notify("👋 Это демо-режим: выход отключён", "info")}
      >
        <IconLogout width={17} height={17} /> Выйти из аккаунта
      </Button>

      <p className={cn("mt-5 text-center text-xs text-muted")}>
        MarketPulse v0.1 · «Твой пульс маркетинга» 💙💚
      </p>
    </div>
  );
}
