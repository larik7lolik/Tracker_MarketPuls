import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import { useApp } from "@/app/store";
import { cn } from "@/shared/lib/cn";
import { IconCheck, IconX } from "./x-icon";
import { AppHeader } from "@/widgets/header/AppHeader";
import { BottomTabs } from "@/widgets/tabs/BottomTabs";

/** Тост-уведомления в стиле ТЗ (§6): тон дружелюбный, мотивирующий. */
export function ToastHost() {
  const { toast, dismissToast } = useApp();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(dismissToast, 3500);
    return () => clearTimeout(timer);
  }, [toast, dismissToast]);

  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4">
      <div
        key={toast.id}
        className={cn(
          "animate-slide-down pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-card border px-4 py-3 text-sm font-medium shadow-soft",
          toast.tone === "success"
            ? "border-growth/30 bg-card text-ink"
            : "border-info/30 bg-card text-ink",
        )}
        role="status"
      >
        <span
          className={cn(
            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white",
            toast.tone === "success" ? "bg-growth" : "bg-info",
          )}
        >
          <IconCheck width={13} height={13} strokeWidth={3} />
        </span>
        <span>{toast.text}</span>
        <button
          type="button"
          aria-label="Закрыть"
          onClick={dismissToast}
          className="ml-1 mt-0.5 text-muted transition-colors hover:text-ink"
        >
          <IconX width={14} height={14} />
        </button>
      </div>
    </div>
  );
}

/** Базовый layout: шапка + контент + нижние табы. */
export function AppLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <AppHeader />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pb-28 pt-5">
        <Outlet />
      </main>
      <BottomTabs />
      <ToastHost />
    </div>
  );
}
