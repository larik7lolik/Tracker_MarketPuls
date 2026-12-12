import { NavLink } from "react-router-dom";
import { cn } from "@/shared/lib/cn";
import {
  IconChart,
  IconHome,
  IconTrophy,
  IconUser,
  IconWallet,
} from "@/shared/ui/icons";

const tabs = [
  { to: "/", label: "Главная", icon: IconHome, end: true },
  { to: "/kpi", label: "KPI", icon: IconChart, end: false },
  { to: "/bonuses", label: "Бонусы", icon: IconWallet, end: false },
  { to: "/level", label: "Уровень", icon: IconTrophy, end: false },
  { to: "/profile", label: "Профиль", icon: IconUser, end: false },
];

/** Нижняя панель навигации (Bottom Tabs) для Telegram Mini Apps. */
export function BottomTabs() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur-md">
      <div
        className="mx-auto flex max-w-lg items-stretch justify-between px-2 pt-1.5"
        style={{ paddingBottom: "max(env(safe-area-inset-bottom), 8px)" }}
      >
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                "flex flex-1 flex-col items-center gap-0.5 rounded-card py-1.5 text-[11px] font-medium transition-colors duration-200",
                isActive ? "text-primary" : "text-muted hover:text-ink",
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  width={22}
                  height={22}
                  strokeWidth={isActive ? 2.2 : 1.8}
                  className={cn(isActive && "scale-105 transition-transform")}
                />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
