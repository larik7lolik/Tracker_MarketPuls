import logo from "@/assets/logo.png";
import { useApp } from "@/app/store";
import { IconBell } from "@/shared/ui/icons";

/** Шапка приложения: логотип MarketPulse + уведомления. */
export function AppHeader() {
  const { user, notify } = useApp();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-lg items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <div className="rounded-[10px] bg-white p-1.5 shadow-soft">
            <img src={logo} alt="MarketPulse" className="h-6 w-auto" draggable={false} />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold text-ink">MarketPulse</p>
            <p className="text-[11px] text-muted">Привет, {user.firstName} 👋</p>
          </div>
        </div>

        <button
          type="button"
          aria-label="Уведомления"
          onClick={() => notify("📊 На этой неделе твои переходы выросли на 23% 🔥", "info")}
          className="relative rounded-full border border-border bg-card p-2.5 text-ink transition-colors hover:border-primary hover:text-primary"
        >
          <IconBell width={20} height={20} />
          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-danger ring-2 ring-card" />
        </button>
      </div>
    </header>
  );
}
