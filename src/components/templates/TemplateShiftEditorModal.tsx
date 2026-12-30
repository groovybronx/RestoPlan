import { Check, Copy, Trash2, User, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { Employee, Role, WeekTemplateShift } from "../../types";
import { DAYS } from "../../utils/time";
import { Modal } from "../Modal";

interface TemplateShiftEditorModalProps {
  shift: WeekTemplateShift;
  roles: Role[];
  employees: Employee[];
  enableMealBreak: boolean;
  defaultBreakMinutes: number;
  onSave: (updated: WeekTemplateShift) => void;
  onDuplicate: (shift: WeekTemplateShift) => void;
  onDelete: (shiftId: string) => void;
  onClose: () => void;
}

export function TemplateShiftEditorModal({
  shift,
  roles,
  employees,
  enableMealBreak,
  defaultBreakMinutes,
  onSave,
  onDuplicate,
  onDelete,
  onClose,
}: TemplateShiftEditorModalProps) {
  const [roleId, setRoleId] = useState<string>(shift.roleId);
  const [startTime, setStartTime] = useState<string>(shift.startTime);
  const [endTime, setEndTime] = useState<string>(shift.endTime);
  const [breakMinutes, setBreakMinutes] = useState<string>(
    shift.breakMinutes !== undefined ? String(shift.breakMinutes) : "",
  );
  const [employeeId, setEmployeeId] = useState<string>(shift.employeeId ?? "");

  const activeEmployees = employees
    .filter((e) => e.active)
    .sort((a, b) =>
      `${a.firstName} ${a.lastName}`.localeCompare(
        `${b.firstName} ${b.lastName}`,
        "fr",
      ),
    );

  const dayLabel = DAYS[shift.dayOfWeek]?.label ?? "Jour";
  const serviceLabel = shift.service === "MIDI" ? "Midi" : "Soir";

  const handleSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const role = roles.find((r) => r.id === roleId);
    if (!role) return;
    const parsedBreak =
      breakMinutes.trim() === ""
        ? undefined
        : Math.max(0, Math.round(Number(breakMinutes) || 0));

    const updated: WeekTemplateShift = {
      ...shift,
      roleId: role.id,
      department: role.department,
      startTime,
      endTime,
    };
    if (employeeId) {
      updated.employeeId = employeeId;
    } else {
      delete updated.employeeId;
    }
    if (parsedBreak !== undefined) {
      updated.breakMinutes = parsedBreak;
    } else {
      delete updated.breakMinutes;
    }
    onSave(updated);
    onClose();
  };

  return (
    <Modal onClose={onClose} titleId="tpl-shift-editor-title">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div>
            <h3
              id="tpl-shift-editor-title"
              className="text-sm font-bold text-fg"
            >
              Modifier le créneau type
            </h3>
            <p className="text-[11px] text-fg-muted capitalize">
              {dayLabel} · {serviceLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l'éditeur de créneau"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-hover"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label
              htmlFor="tpl-shift-role"
              className="block text-xs font-semibold text-fg-secondary mb-1"
            >
              Poste
            </label>
            <select
              id="tpl-shift-role"
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
              className="w-full rp-input"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.department === "SALLE" ? "Salle" : "Cuisine"})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="tpl-shift-start"
                className="block text-xs font-semibold text-fg-secondary mb-1"
              >
                Début
              </label>
              <input
                id="tpl-shift-start"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rp-input"
              />
            </div>
            <div>
              <label
                htmlFor="tpl-shift-end"
                className="block text-xs font-semibold text-fg-secondary mb-1"
              >
                Fin
              </label>
              <input
                id="tpl-shift-end"
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rp-input"
              />
            </div>
          </div>

          {enableMealBreak && (
            <div>
              <label
                htmlFor="tpl-shift-break"
                className="block text-xs font-semibold text-fg-secondary mb-1"
              >
                Pause repas (minutes — vide = {defaultBreakMinutes} min par
                défaut)
              </label>
              <input
                id="tpl-shift-break"
                type="number"
                min={0}
                max={240}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(e.target.value)}
                placeholder={`${defaultBreakMinutes}`}
                className="w-full rp-input"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="tpl-shift-employee"
              className="block text-xs font-semibold text-fg-secondary mb-1 flex items-center gap-1.5"
            >
              <User className="w-3.5 h-3.5 text-fg-muted" />
              Pré-assignation d&apos;équipier (optionnel)
            </label>
            <select
              id="tpl-shift-employee"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full rp-input"
            >
              <option value="">
                Aucun — poste anonyme (à pourvoir sur le planning)
              </option>
              {activeEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.firstName} {emp.lastName} (
                  {emp.status === "EXTRA" ? "Extra" : "Contrat"})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-border bg-surface-2/40 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onDelete(shift.id);
                onClose();
              }}
              aria-label="Supprimer ce créneau"
              className="h-8 px-2.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Supprimer
            </button>
            <button
              type="button"
              onClick={() => {
                onDuplicate(shift);
                onClose();
              }}
              aria-label="Dupliquer ce créneau sur la même case"
              className="h-8 px-2.5 rounded-lg text-xs font-medium text-fg-secondary hover:bg-hover flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" />
              Dupliquer
            </button>
          </div>

          <button
            type="submit"
            className="h-8 px-3.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            Enregistrer
          </button>
        </div>
      </form>
    </Modal>
  );
}
