import { useState } from "react";
import { createTeamUser } from "@/shared/api/client";
import { haptic } from "@/shared/api/telegram";
import { Button } from "@/shared/ui/Button";
import { cn } from "@/shared/lib/cn";
import { IconPlus } from "@/shared/ui/icons";
import { IconX } from "@/widgets/layout/x-icon";

/** Должности по ТЗ §1.3. */
const POSITIONS = [
  "Стажёр-маркетолог",
  "Маркетолог",
  "Старший маркетолог",
  "Ведущий маркетолог",
  "Руководитель направления",
];

interface AddUserModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

/** Модалка создания маркетолога (ТЗ §1.3: ручное назначение админом). */
export function AddUserModal({ open, onClose, onCreated }: AddUserModalProps) {
  const [name, setName] = useState("");
  const [position, setPosition] = useState<string>(POSITIONS[0]);
  const [telegramId, setTelegramId] = useState("");
  const [referralLink, setReferralLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const reset = () => {
    setName("");
    setPosition(POSITIONS[0]);
    setTelegramId("");
    setReferralLink("");
    setError(null);
  };

  const close = () => {
    reset();
    onClose();
  };

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Укажи имя маркетолога");
      return;
    }
    if (telegramId.trim() && !/^\d+$/.test(telegramId.trim())) {
      setError("Telegram ID — только цифры");
      return;
    }

    setSaving(true);
    setError(null);
    const ok = await createTeamUser({
      name: trimmed,
      position,
      telegramId: telegramId.trim() ? Number(telegramId.trim()) : undefined,
      referralLink: referralLink.trim() || undefined,
    });
    setSaving(false);

    if (ok) {
      haptic("success");
      onCreated();
      close();
    } else {
      setError("Не удалось создать: проверь, что API-сервер запущен");
    }
  };

  const inputClass =
    "w-full rounded-card border border-border bg-background px-3.5 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-muted/60 focus:border-primary";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-label="Добавить маркетолога"
    >
      <div
        className="animate-fade-in max-h-[85vh] w-full max-w-md overflow-y-auto rounded-card border border-border bg-card p-5 shadow-soft"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-ink">Новый маркетолог</h3>
          <button
            type="button"
            aria-label="Закрыть"
            onClick={close}
            className="rounded-full p-1.5 text-muted transition-colors hover:text-ink"
          >
            <IconX />
          </button>
        </div>

        <div className="space-y-3.5">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">
              Имя и фамилия *
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Иван Петров"
              autoFocus
              className={inputClass}
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">
              Должность (ТЗ §1.3)
            </span>
            <select
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className={cn(inputClass, "appearance-none")}
            >
              {POSITIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">
              Telegram ID <span className="text-muted/70">(необязательно)</span>
            </span>
            <input
              value={telegramId}
              onChange={(e) => setTelegramId(e.target.value)}
              inputMode="numeric"
              placeholder="884213675"
              className={cn(inputClass, "kpi-number")}
            />
            <span className="mt-1 block text-[11px] text-muted">
              Для пушей от бота. Если пусто — создадим демо-ID.
            </span>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">
              Реферальная ссылка <span className="text-muted/70">(необязательно)</span>
            </span>
            <input
              value={referralLink}
              onChange={(e) => setReferralLink(e.target.value)}
              inputMode="url"
              placeholder="https://example.com/?ref=…"
              className={inputClass}
            />
          </label>
        </div>

        {error && (
          <p className="mt-3 rounded-card bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
            {error}
          </p>
        )}

        <div className="mt-5 flex gap-2">
          <Button variant="secondary" block onClick={close}>
            Отмена
          </Button>
          <Button block onClick={submit} disabled={saving}>
            <IconPlus width={16} height={16} />
            {saving ? "Создаём…" : "Добавить"}
          </Button>
        </div>
      </div>
    </div>
  );
}
