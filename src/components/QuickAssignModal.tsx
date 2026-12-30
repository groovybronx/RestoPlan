import { Modal } from "./Modal";
import { AlertTriangle, Plus, X } from "lucide-react";
import { useMemo } from "react";
import { rankCandidatesForSlot } from "../domain/assignment";
import type {
  Absence,
  Employee,
  HalfDayConfig,
  OperationMode,
  QuickAssignModalState,
  Role,
  Settings,
  Shift,
} from "../types";
import { formatHours, getDayOfWeekIndex, parseISODate } from "../utils/time";

interface QuickAssignModalProps {
  modal: QuickAssignModalState;
  role: Role | undefined;
  employees: Employee[];
  allShifts: Shift[];
  absences: Absence[];
  settings: Settings;
  config: HalfDayConfig;
  operationMode: OperationMode;
  onClose: () => void;
  onAssign: (employeeId: string) => void;
}

export function QuickAssignModal({
  modal,
  role,
  employees,
  allShifts,
  absences,
  settings,
  config,
  operationMode,
  onClose,
  onAssign,
}: QuickAssignModalProps) {
  const candidates = useMemo(() => {
    const dayOfWeek = getDayOfWeekIndex(parseISODate(modal.dateIso));
    return rankCandidatesForSlot({
      employees,
      allShifts,
      absences,
      settings,
      dateIso: modal.dateIso,
      dayOfWeek,
      service: modal.service,
      roleId: modal.roleId,
      startTime: config.startTime,
      endTime: config.endTime,
    });
  }, [
    employees,
    allShifts,
    absences,
    settings,
    modal,
    config.startTime,
    config.endTime,
  ]);

  const dLabel = parseISODate(modal.dateIso).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "2-digit",
    month: "short",
  });

  return (
    <Modal onClose={onClose} titleId="quick-assign-title" variant="center">
      <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: role?.color }}
              />
              <h3
                id="quick-assign-title"
                className="text-sm font-bold text-slate-900 dark:text-white"
              >
                Assigner — {role?.name}
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 capitalize mt-0.5">
              {dLabel} ·{" "}
              {modal.service === "MIDI"
                ? operationMode === "CONTINU"
                  ? "Continu"
                  : "Midi"
                : "Soir"}{" "}
              ({config.startTime}–{config.endTime})
            </p>
          </div>
          <button
            type="button"
            aria-label="Fermer"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2 overflow-y-auto flex-1">
          {candidates.length === 0 ? (
            <p className="text-xs text-slate-600 dark:text-slate-400 text-center py-6">
              Tous les équipiers sont déjà assignés sur ce service.
            </p>
          ) : (
            candidates.map(
              ({
                employee: emp,
                priority,
                hasSkill,
                blocked,
                reasons,
                weeklyHours,
                contractDeficit,
              }) => (
                <button
                  key={emp.id}
                  onClick={() => onAssign(emp.id)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                    blocked
                      ? "bg-slate-100/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800/70 opacity-75 hover:border-amber-400 dark:hover:border-amber-500/60"
                      : "bg-slate-50 dark:bg-[#0B0F19] border-slate-200 dark:border-slate-800 hover:border-indigo-500"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-xs font-semibold ${
                          blocked
                            ? "text-slate-600 dark:text-slate-400"
                            : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {emp.firstName} {emp.lastName}
                      </span>
                      {emp.status === "EXTRA" && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300">
                          EXTRA
                        </span>
                      )}
                      {!blocked &&
                        emp.status === "CONTRACT" &&
                        contractDeficit > 0 && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                            -{formatHours(contractDeficit)} à rattraper
                          </span>
                        )}
                      {!blocked &&
                        emp.status === "CONTRACT" &&
                        emp.weeklyContractHours &&
                        contractDeficit === 0 && (
                          <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {formatHours(weeklyHours)}/{emp.weeklyContractHours}
                            h
                          </span>
                        )}
                    </div>
                    <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                      {hasSkill
                        ? `Polyvalence priorité #${priority}`
                        : "Autre poste (dépannage)"}
                      {" · "}
                      {formatHours(weeklyHours)} sem.
                    </div>
                    {blocked && reasons.length > 0 && (
                      <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>{reasons.join(" · ")}</span>
                      </div>
                    )}
                  </div>
                  <Plus
                    className={`w-4 h-4 shrink-0 ${
                      blocked ? "text-slate-400" : "text-indigo-400"
                    }`}
                  />
                </button>
              ),
            )
          )}
        </div>
      </div>
    </Modal>
  );
}
