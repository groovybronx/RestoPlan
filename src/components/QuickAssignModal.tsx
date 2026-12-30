import { Modal } from "./Modal";
import { Plus, X } from "lucide-react";
import { useMemo } from "react";
import type {
  Employee,
  HalfDayConfig,
  OperationMode,
  QuickAssignModalState,
  Role,
  Shift,
} from "../types";
import { parseISODate } from "../utils/time";

interface QuickAssignModalProps {
  modal: QuickAssignModalState;
  role: Role | undefined;
  employees: Employee[];
  allShifts: Shift[];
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
  config,
  operationMode,
  onClose,
  onAssign,
}: QuickAssignModalProps) {
  const candidates = useMemo(() => {
    return employees
      .filter(
        (emp) =>
          !allShifts.some(
            (s) =>
              s.employeeId === emp.id &&
              s.date === modal.dateIso &&
              s.service === modal.service,
          ),
      )
      .map((emp) => {
        const sk = emp.skills.find((s) => s.roleId === modal.roleId);
        return { emp, priority: sk ? sk.priority : 99, hasSkill: Boolean(sk) };
      })
      .sort((a, b) => {
        if (a.hasSkill !== b.hasSkill) return a.hasSkill ? -1 : 1;
        if (a.priority !== b.priority) return a.priority - b.priority;
        if (a.emp.status !== b.emp.status)
          return a.emp.status === "CONTRACT" ? -1 : 1;
        return a.emp.firstName.localeCompare(b.emp.firstName);
      });
  }, [employees, allShifts, modal]);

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
            candidates.map(({ emp, priority, hasSkill }) => (
              <button
                key={emp.id}
                onClick={() => onAssign(emp.id)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 hover:border-indigo-500 text-left transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {emp.firstName} {emp.lastName}
                    </span>
                    {emp.status === "EXTRA" && (
                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300">
                        EXTRA
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                    {hasSkill
                      ? `Polyvalence priorité #${priority}`
                      : "Autre poste (dépannage)"}
                  </div>
                </div>
                <Plus className="w-4 h-4 text-indigo-400" />
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
