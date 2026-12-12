import { useState } from "react";
import { useApp } from "@/app/store";
import { Button } from "@/shared/ui/Button";
import { cn } from "@/shared/lib/cn";
import { haptic } from "@/shared/api/telegram";
import { IconX } from "@/widgets/layout/x-icon";

type EntryType = "click" | "payment" | "revenue";

const typeOptions: Array<{ value: EntryType; label: string; unit: string; hint: string }> = [
  { value: "click", label: "Переходы", unit: "переходов", hint: "1 переход = 1 XP" },
  { value: "payment", label: "Оплаты", unit: "оплат", hint: "1 оплата = 10 XP" },
  { value: "revenue", label: "Выручка", unit: "₽", hint: "1000 ₽ = 5 XP" },
];

interface ManualKpiModalProps {
  open: boolean;
  onClose: () => void;
}

/** Ручной ввод данных для теста (ТЗ §8: «Ручной ввод данных»). */
export function ManualKpiModal({ open, onClose }: ManualKpiModalProps) {
  const { addManualEntry } = useApp();
  const [type, setType] = useState<EntryType>("click");
  const [value, setValue] = useState("");

  if (!open) return null;

  const selected = typeOptions.find((o) => o.value === type)!;
  const numeric = Number(value.replace(/\s/g, "").replace(",", "."));

  const submit = () => {
    if (!numeric || numeric <= 0) return;
    addManualEntry(type, numeric);
    haptic("success");
    setValue("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Добавить данные"
    >
      <div
        className="animate-fade-in w-full max-w-md rounded-card border border-border bg-card p-5 shadow-soft"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-ink">Добавить данные</h3>
          <button
            type="button"
            aria-label="Закрыть"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted transition-colors hover:text-ink"
          >
            <IconX />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2">
          {typeOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setType(opt.value)}
              className={cn(
                "rounded-card border px-2 py-2.5 text-xs font-semibold transition-all duration-200",
                type === opt.value
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-background text-muted hover:text-ink",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <label className="mb-1 block text-xs font-medium text-muted">
          Значение, {selected.unit}
        </label>
        <input
          type="number"
          inputMode="decimal"
          min={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder={type === "revenue" ? "5000" : "10"}
          autoFocus
          className="kpi-number w-full rounded-card border border-border bg-background px-4 py-3 text-xl text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-primary"
        />
        <p className="mt-2 text-xs text-muted">
          {selected.hint} — XP и KPI обновятся сразу ✨
        </p>

        <div className="mt-5 flex gap-2">
          <Button variant="secondary" block onClick={onClose}>
            Отмена
          </Button>
          <Button block onClick={submit} disabled={!numeric || numeric <= 0}>
            Добавить
          </Button>
        </div>
      </div>
    </div>
  );
}
