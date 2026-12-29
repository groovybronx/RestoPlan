import {
  BarChart3,
  Calendar,
  Moon,
  Settings as SettingsIcon,
  Sun,
  Users,
  Utensils,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ThemeMode } from "../hooks/useTheme";
import type { ActiveTab, OperationMode } from "../types";

const NAV_TABS: Array<{ id: ActiveTab; label: string; icon: LucideIcon }> = [
  { id: "planning", label: "Planning", icon: Calendar },
  { id: "team", label: "Équipe", icon: Users },
  { id: "stats", label: "Stats", icon: BarChart3 },
  { id: "settings", label: "Paramètres", icon: SettingsIcon },
];

interface AppSidebarProps {
  restaurantName: string;
  operationMode: OperationMode;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function AppSidebar({
  restaurantName,
  operationMode,
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
}: AppSidebarProps) {
  return (
    <aside
      aria-label="Navigation principale"
      className="no-print shrink-0 flex md:flex-col items-center justify-between md:justify-start bg-[var(--rp-bg-surface)] border-b md:border-b-0 md:border-r border-[var(--rp-border)] px-3 py-2 md:px-0 md:py-3 md:w-[60px] z-30 md:sticky md:top-0 md:h-screen"
    >
      <div className="flex md:flex-col items-center gap-3 md:gap-4 w-auto md:w-full">
        <div
          title={`${restaurantName} · ${operationMode}`}
          className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-sm text-white shrink-0"
        >
          <Utensils className="w-4 h-4" />
        </div>

        <nav
          role="tablist"
          aria-label="Sections de l'application"
          className="flex md:flex-col items-center gap-1 md:gap-1.5 md:mt-2 md:w-full md:px-2"
        >
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={tab.label}
                title={tab.label}
                onClick={() => onTabChange(tab.id)}
                className={`group relative flex items-center justify-center w-9 h-9 md:w-10 md:h-10 rounded-xl transition-colors ${
                  isActive
                    ? "bg-blue-600/12 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400"
                    : "text-[var(--rp-text-muted)] hover:text-[var(--rp-text-primary)] hover:bg-[var(--rp-bg-hover)]"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="hidden md:block absolute -left-2 top-2 bottom-2 w-0.5 rounded-r bg-blue-600 dark:bg-blue-400"
                  />
                )}
                <Icon className="w-[18px] h-[18px]" />
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex md:flex-col items-center gap-1.5 md:mt-auto md:pt-3 md:border-t md:border-[var(--rp-border)] md:w-10">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={
            theme === "light"
              ? "Activer le thème sombre"
              : "Activer le thème clair"
          }
          title={theme === "light" ? "Thème sombre" : "Thème clair"}
          className="flex items-center justify-center w-9 h-9 md:w-10 md:h-10 rounded-xl text-[var(--rp-text-muted)] hover:text-[var(--rp-text-primary)] hover:bg-[var(--rp-bg-hover)] transition-colors"
        >
          {theme === "light" ? (
            <Moon className="w-[18px] h-[18px]" />
          ) : (
            <Sun className="w-[18px] h-[18px]" />
          )}
        </button>
      </div>
    </aside>
  );
}
