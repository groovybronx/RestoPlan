import { Lock, LockOpen } from "lucide-react";
import type { DateInfo, PlanningMode } from "../../types";

export interface PlanningGridHeaderProps {
  weekDates: DateInfo[];
  todayIso: string;
  planningMode: PlanningMode;
  onPlanningModeChange: (mode: PlanningMode) => void;
  lockedDateSet: ReadonlySet<string>;
  isWeekPublished: boolean;
  onToggleLockDate: (dateIso: string) => void;
}

export function PlanningGridHeader({
  weekDates,
  todayIso,
  planningMode,
  onPlanningModeChange,
  lockedDateSet,
  isWeekPublished,
  onToggleLockDate,
}: PlanningGridHeaderProps) {
  return (
    <thead className="sticky top-0 z-20 bg-surface">
      <tr>
        {/* Corner toggle: Employés | Postes */}
        <th className="sticky left-0 z-30 bg-surface border-r border-b border-border px-3 py-2 text-left align-bottom min-w-[200px]">
          <div className="flex items-center gap-3 text-[12px]">
            <button
              type="button"
              onClick={() => onPlanningModeChange("EMPLOYEE")}
              className={`relative pb-1.5 font-semibold transition-colors ${
                planningMode === "EMPLOYEE"
                  ? "text-fg"
                  : "text-fg-muted hover:text-fg"
              }`}
            >
              Employés
              {planningMode === "EMPLOYEE" && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onPlanningModeChange("ROLE")}
              className={`relative pb-1.5 font-semibold transition-colors ${
                planningMode === "ROLE"
                  ? "text-fg"
                  : "text-fg-muted hover:text-fg"
              }`}
            >
              Postes
              {planningMode === "ROLE" && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t" />
              )}
            </button>
          </div>
        </th>

        {weekDates.map((d) => {
          const isToday = d.iso === todayIso;
          const isDayLocked = lockedDateSet.has(d.iso);
          const effectivelyLocked = isWeekPublished || isDayLocked;
          return (
            <th
              key={d.iso}
              style={
                isToday ? { backgroundColor: "var(--rp-today-bg)" } : undefined
              }
              className="bg-surface border-r border-b border-border px-2 py-2 font-medium min-w-[132px]"
            >
              <div className="flex items-center justify-center gap-1.5 text-[12px]">
                <span
                  className={
                    isToday
                      ? "font-semibold text-blue-700 dark:text-blue-300"
                      : "text-fg-secondary"
                  }
                >
                  {d.short}.
                </span>
                <span
                  className={
                    isToday
                      ? "inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-600 text-white font-bold text-[11px]"
                      : "font-semibold text-fg"
                  }
                >
                  {d.dayNum}
                </span>
                <span className="text-fg-muted">{d.monthShort}</span>
              </div>
              <div className="no-print flex items-center justify-end mt-1">
                <button
                  type="button"
                  disabled={isWeekPublished}
                  onClick={() => onToggleLockDate(d.iso)}
                  title={
                    isWeekPublished
                      ? "Semaine publiée (verrouillée)"
                      : isDayLocked
                        ? "Déverrouiller cette journée"
                        : "Verrouiller cette journée"
                  }
                  aria-label={
                    isDayLocked
                      ? `Déverrouiller le ${d.label} ${d.dayNum}`
                      : `Verrouiller le ${d.label} ${d.dayNum}`
                  }
                  className={`p-0.5 rounded transition-colors ${
                    effectivelyLocked
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-fg-muted/60 hover:text-fg"
                  } disabled:cursor-not-allowed`}
                >
                  {effectivelyLocked ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <LockOpen className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </th>
          );
        })}

        <th className="sticky right-0 z-30 bg-surface border-l border-b border-border px-3 py-2 text-right font-semibold text-fg min-w-[100px]">
          Total
        </th>
      </tr>
    </thead>
  );
}
