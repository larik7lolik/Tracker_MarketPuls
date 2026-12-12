import logo from "@/assets/logo.png";

/** Экран загрузки с логотипом (пульс-анимация по слогану «Твой пульс маркетинга»). */
export function SplashScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-6">
      <div className="animate-mp-pulse rounded-card bg-white p-4 shadow-soft">
        <img src={logo} alt="MarketPulse" className="h-14 w-auto" draggable={false} />
      </div>

      <div className="text-center">
        <p className="text-lg font-bold text-ink">Твой пульс маркетинга</p>
        <p className="mt-1 text-sm text-muted">Загружаем твои KPI…</p>
      </div>

      <div className="h-1 w-40 overflow-hidden rounded-full bg-muted/15">
        <div className="h-full w-1/2 animate-mp-pulse rounded-full bg-gradient-to-r from-primary to-growth" />
      </div>
    </div>
  );
}
