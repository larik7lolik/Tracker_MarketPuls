import { useEffect, useState } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppProvider } from "./store";
import { initTelegram } from "@/shared/api/telegram";
import { AppLayout } from "@/widgets/layout/AppLayout";
import { SplashScreen } from "@/widgets/splash/SplashScreen";
import { BonusesPage } from "@/pages/BonusesPage";
import { AdminPage } from "@/pages/AdminPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { KpiPage } from "@/pages/KpiPage";
import { LevelPage } from "@/pages/LevelPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { RatingPage } from "@/pages/RatingPage";

/** Корень приложения: Telegram SDK, провайдер состояния, роутинг (HashRouter). */
export default function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    initTelegram();
    const timer = setTimeout(() => setReady(true), 1100);
    return () => clearTimeout(timer);
  }, []);

  if (!ready) return <SplashScreen />;

  return (
    <AppProvider>
      <HashRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/kpi" element={<KpiPage />} />
            <Route path="/bonuses" element={<BonusesPage />} />
            <Route path="/level" element={<LevelPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/rating" element={<RatingPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </AppProvider>
  );
}
