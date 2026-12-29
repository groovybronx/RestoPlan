import { CalendarDays, ChevronLeft, ChevronRight, Copy, DatabaseBackup, Download, Layers, Printer, RotateCcw, Sparkles, User, UserPlus } from "lucide-react";
import type { ActiveTab, PeriodMode, PlanningMode } from "../types";
import { formatDateISO } from "../utils/time";

interface PeriodToolbarProps {
  activeTab: ActiveTab;
  periodMode: PeriodMode;
  onPeriodModeChange: (mode: PeriodMode) => void;
  planningMode: PlanningMode;
  onPlanningModeChange: (mode: PlanningMode) => void;
  periodLabel: string;
  activeMonday: Date;
  onNavigate: (direction: -1 | 1) => void;
  onToday: () => void;
  onCopyPreviousWeek: () => void;
  onFillGaps: () => void;
  onAutoPlan: () => void;
  onOpenImportExport: () => void;
  onExportJSON: () => void;
  onReopenOnboarding: () => void;
}

export function PeriodToolbar({
  activeTab,
  periodMode,
  onPeriodModeChange,
  planningMode,
  onPlanningModeChange,
  periodLabel,
  activeMonday,
  onNavigate,
  onToday,
  onCopyPreviousWeek,
  onFillGaps,
  onAutoPlan,
  onOpenImportExport,
  onExportJSON,
  onReopenOnboarding,
}: PeriodToolbarProps) {
  return (
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-[#111827] border border-slate-800 rounded-2xl p-3 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onNavigate(-1)}
              className="p-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-slate-700 text-slate-300"
              aria-label={
                periodMode === "WEEK"
                  ? "Semaine précédente"
                  : "Mois précédent"
              }
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-4 py-1.5 rounded-xl bg-[#0B0F19] border border-slate-800 text-center min-w-[205px]">
              <div className="text-xs font-bold text-white capitalize">
                {periodLabel}
              </div>
              <div className="text-[10px] text-slate-400">
                {periodMode === "WEEK"
                  ? `Semaine indexée (${formatDateISO(activeMonday)})`
                  : "Vue synthèse mensuelle"}
              </div>
            </div>
            <button
              onClick={() => onNavigate(1)}
              className="p-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-slate-700 text-slate-300"
              aria-label={
                periodMode === "WEEK" ? "Semaine suivante" : "Mois suivant"
              }
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onToday()}
              className="px-3 py-2 rounded-xl text-xs font-medium bg-[#0B0F19] border border-slate-800 hover:border-slate-700 text-slate-300"
            >
              Aujourd'hui
            </button>

            <div className="flex sm:hidden items-center bg-[#0B0F19] border border-slate-800 rounded-xl p-0.5 text-xs">
              <button
                onClick={() => onPeriodModeChange("WEEK")}
                className={`px-2.5 py-1 rounded-lg font-medium ${
                  periodMode === "WEEK"
                    ? "bg-slate-700 text-white"
                    : "text-slate-400"
                }`}
              >
                Sem.
              </button>
              <button
                onClick={() => onPeriodModeChange("MONTH")}
                className={`px-2.5 py-1 rounded-lg font-medium ${
                  periodMode === "MONTH"
                    ? "bg-slate-700 text-white"
                    : "text-slate-400"
                }`}
              >
                Mois
              </button>
            </div>
          </div>

          {activeTab === "planning" && periodMode === "WEEK" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-[#0B0F19] border border-slate-800 rounded-xl p-1 text-xs">
                <button
                  onClick={() => onPlanningModeChange("EMPLOYEE")}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium transition-colors ${
                    planningMode === "EMPLOYEE"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  Par Équipier
                </button>
                <button
                  onClick={() => onPlanningModeChange("ROLE")}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium transition-colors ${
                    planningMode === "ROLE"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  Par Poste
                </button>
              </div>

              <button
                onClick={onCopyPreviousWeek}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#0B0F19] border border-slate-700 text-slate-200 hover:bg-slate-800"
                title="Copier tous les créneaux de la semaine précédente vers cette semaine"
                aria-label="Copier tous les créneaux de la semaine précédente vers cette semaine"
              >
                <Copy className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden sm:inline">Copier sem. préc.</span>
              </button>

              <button
                onClick={onFillGaps}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/40 hover:bg-amber-500/25"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Combler Extras
              </button>

              <button
                onClick={onAutoPlan}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Auto-planifier
              </button>

              <button
                onClick={() => onOpenImportExport()}
                className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-indigo-500/50 text-slate-300 text-xs font-medium"
                title="Import / Export JSON & Snapshots IndexedDB"
                aria-label="Import / Export JSON & Snapshots IndexedDB"
              >
                <DatabaseBackup className="w-4 h-4 text-indigo-400" />
                <span className="hidden xl:inline">Sauvegardes</span>
              </button>
              <button
                onClick={onExportJSON}
                className="p-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-slate-600 text-slate-300"
                title="Exporter JSON"
                aria-label="Exporter JSON"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                onClick={() => window.print()}
                className="p-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-slate-600 text-slate-300"
                title="Imprimer"
                aria-label="Imprimer"
              >
                <Printer className="w-4 h-4" />
              </button>
              <button
                onClick={onReopenOnboarding}
                className="p-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-rose-500/50 text-slate-400 hover:text-rose-300"
                title="Nouveau restaurant / Onboarding"
                aria-label="Nouveau restaurant / Onboarding"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === "stats" && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <CalendarDays className="w-4 h-4 text-indigo-400" />
              <span>
                Statistiques synchronisées sur :{" "}
                <strong className="text-white">
                  {periodMode === "WEEK" ? "la semaine" : "le mois"}
                </strong>
              </span>
            </div>
          )}
        </div>
  );
}
