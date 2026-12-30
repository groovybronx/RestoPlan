import { Modal } from "./Modal";
import { Trash2, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { STATUS_META } from "../data/defaults";
import type {
  Employee,
  HalfDayConfig,
  OperationMode,
  Role,
  RolesMap,
  ServiceType,
  ShiftInput,
  ShiftModalState,
  ShiftStatus,
} from "../types";
import {
  calculateDurationHours,
  formatHours,
  parseISODate,
} from "../utils/time";

interface ShiftModalProps {
  modal: ShiftModalState;
  employee: Employee | undefined;
  roles: Role[];
  rolesMap: RolesMap;
  config: HalfDayConfig;
  operationMode: OperationMode;
  onClose: () => void;
  onSave: (shiftData: ShiftInput) => void;
  onDelete: (employeeId: string, dateIso: string, service: ServiceType) => void;
}

const SHIFT_STATUS_ENTRIES = Object.entries(STATUS_META) as Array<
  [ShiftStatus, (typeof STATUS_META)[ShiftStatus]]
>;

export function ShiftModal({
  modal,
  employee,
  roles,
  rolesMap,
  config,
  operationMode,
  onClose,
  onSave,
  onDelete,
}: ShiftModalProps) {
  const defaultRoleId =
    modal.existingShift?.roleId ??
    [...(employee?.skills ?? [])].sort((a, b) => a.priority - b.priority)[0]
      ?.roleId ??
    roles[0].id;

  const [roleId, setRoleId] = useState<string>(defaultRoleId);
  const [status, setStatus] = useState<ShiftStatus>(
    modal.existingShift?.status ?? "WORKED",
  );
  const [startTime, setStartTime] = useState<string>(
    modal.existingShift?.startTime ?? config.startTime,
  );
  const [endTime, setEndTime] = useState<string>(
    modal.existingShift?.endTime ?? config.endTime,
  );

  const selectedRole = rolesMap[roleId];
  const dLabel = parseISODate(modal.dateIso).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });

  const handleSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    onSave({
      employeeId: modal.employeeId,
      date: modal.dateIso,
      service: modal.service,
      roleId,
      department: selectedRole?.department ?? "SALLE",
      startTime,
      endTime,
      status,
      isAutoFilledExtra: modal.existingShift?.isAutoFilledExtra ?? false,
    });
  };

  return (
    <Modal onClose={onClose} titleId="shift-modal-title" variant="center">
      <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3
              id="shift-modal-title"
              className="text-sm font-bold text-slate-900 dark:text-white"
            >
              {employee?.firstName} {employee?.lastName}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 capitalize">
              {dLabel} ·{" "}
              {modal.service === "MIDI"
                ? operationMode === "CONTINU"
                  ? "Continu"
                  : "Midi"
                : "Soir"}
            </p>
          </div>
          <button
            aria-label="Fermer"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {SHIFT_STATUS_ENTRIES.map(([key, meta]) => (
              <button
                type="button"
                key={key}
                onClick={() => setStatus(key)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
                  status === key
                    ? meta.badge
                    : "bg-slate-50 dark:bg-[#0B0F19] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600"
                }`}
              >
                {meta.label}
              </button>
            ))}
          </div>

          {status === "WORKED" && (
            <>
              <select
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              >
                <optgroup label="SALLE">
                  {roles
                    .filter((r) => r.department === "SALLE")
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="CUISINE">
                  {roles
                    .filter((r) => r.department === "CUISINE")
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </optgroup>
              </select>

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Durée :{" "}
                <strong className="text-slate-900 dark:text-white">
                  {formatHours(calculateDurationHours(startTime, endTime))}
                </strong>
              </p>
            </>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
            {modal.existingShift ? (
              <button
                type="button"
                onClick={() =>
                  onDelete(modal.employeeId, modal.dateIso, modal.service)
                }
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Supprimer
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
}
