import {
  AlertTriangle,
  BarChart3,
  Calendar,
  Settings as SettingsIcon,
  Users,
  Utensils,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ActiveTab, OperationMode, PeriodMode } from "../types";

const NAV_TABS: Array<{ id: ActiveTab; label: string; icon: LucideIcon }> = [
  { id: "planning", label: "Planning", icon: Calendar },
  { id: "team", label: "Équipe", icon: Users },
  { id: "stats", label: "Stats", icon: BarChart3 },
  { id: "settings", label: "Paramètres", icon: SettingsIcon },
];

interface AppHeaderProps {
  restaurantName: string;
  operationMode: OperationMode;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  periodMode: PeriodMode;
  onPeriodModeChange: (mode: PeriodMode) => void;
  alertCount: number;
  onOpenAlerts: () => void;
}

export function AppHeader({
  restaurantName,
  operationMode,
  activeTab,
  onTabChange,
  periodMode,
  onPeriodModeChange,
  alertCount,
  onOpenAlerts,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0F19]/90 backdrop-blur-md no-print">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Utensils className="w-5 h-5 text-white" />
          </div>
          <div className="hidden sm:block">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-white">
                RestoPlan
              </h1>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                Studio
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-none mt-0.5">
              {restaurantName} · {operationMode}
            </p>
          </div>
        </div>

        <nav
          aria-label="Navigation principale"
          role="tablist"
          className="flex items-center bg-[#111827] border border-slate-800 rounded-xl p-1"
        >
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                aria-label={tab.label}
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden md:inline">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center bg-[#111827] border border-slate-800 rounded-xl p-0.5 text-xs">
            <button
              onClick={() => onPeriodModeChange("WEEK")}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                periodMode === "WEEK"
                  ? "bg-slate-700 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Semaine
            </button>
            <button
              onClick={() => onPeriodModeChange("MONTH")}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                periodMode === "MONTH"
                  ? "bg-slate-700 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Mois
            </button>
          </div>

          <button
            onClick={() => onOpenAlerts()}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
              alertCount > 0
                ? "bg-amber-500/10 border-amber-500/40 text-amber-300 hover:bg-amber-500/20"
                : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span className="hidden lg:inline">Alertes</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                alertCount > 0
                  ? "bg-amber-500 text-slate-950"
                  : "bg-emerald-500/30 text-emerald-200"
              }`}
            >
              {alertCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
