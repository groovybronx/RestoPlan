import type { PlanningMode } from "../../types";

export interface PlanningModeToggleProps {
  planningMode: PlanningMode;
  onPlanningModeChange: (mode: PlanningMode) => void;
}

export function PlanningModeToggle({
  planningMode,
  onPlanningModeChange,
}: PlanningModeToggleProps) {
  return (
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
          planningMode === "ROLE" ? "text-fg" : "text-fg-muted hover:text-fg"
        }`}
      >
        Postes
        {planningMode === "ROLE" && (
          <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t" />
        )}
      </button>
    </div>
  );
}
