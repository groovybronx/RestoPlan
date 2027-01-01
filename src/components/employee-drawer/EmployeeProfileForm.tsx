import { ArrowDown, ArrowUp } from "lucide-react";
import { type FormEvent, useState } from "react";
import { DEFAULT_EMPLOYEE_LIMITS } from "../../data/defaults";
import type { Employee, EmployeeDraft, Role, RolesMap } from "../../types";
import {
  buildDraftFromEmployee,
  moveEmployeeSkill,
  normalizeProfileDraftForSave,
  toggleEmployeeSkill,
} from "./employeeDrawerHelpers";

interface EmployeeProfileFormProps {
  isCreate: boolean;
  employee?: Employee;
  initialDraft?: EmployeeDraft;
  roles: Role[];
  rolesMap: RolesMap;
  onSaveEmployee: (employee: EmployeeDraft) => void;
  onCancel: () => void;
}

export function EmployeeProfileForm({
  isCreate,
  employee,
  initialDraft,
  roles,
  rolesMap,
  onSaveEmployee,
  onCancel,
}: EmployeeProfileFormProps) {
  // Resync profile form state if the employee record updates while mounted
  const [syncedEmployee, setSyncedEmployee] = useState<Employee | undefined>(
    employee,
  );
  const [form, setForm] = useState<EmployeeDraft>(() =>
    buildDraftFromEmployee(employee, initialDraft, roles),
  );
  if (employee !== syncedEmployee) {
    setSyncedEmployee(employee);
    setForm(buildDraftFromEmployee(employee, initialDraft, roles));
  }

  const sortedFormSkills = [...form.skills].sort(
    (a, b) => a.priority - b.priority,
  );

  const handleToggleSkill = (roleId: string): void => {
    setForm({
      ...form,
      skills: toggleEmployeeSkill(form.skills, roleId),
    });
  };

  const handleMoveSkill = (index: number, direction: -1 | 1): void => {
    setForm({
      ...form,
      skills: moveEmployeeSkill(form.skills, index, direction),
    });
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const normalized = normalizeProfileDraftForSave(form);
    if (!normalized) return;
    onSaveEmployee(normalized);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-fg-muted mb-1">Prénom</label>
          <input
            required
            type="text"
            value={form.firstName}
            onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            className="w-full rp-input"
          />
        </div>
        <div>
          <label className="block text-xs text-fg-muted mb-1">Nom</label>
          <input
            required
            type="text"
            value={form.lastName}
            onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            className="w-full rp-input"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs text-fg-muted mb-1.5">Statut</label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              setForm({
                ...form,
                status: "CONTRACT",
                weeklyContractHours:
                  form.weeklyContractHours ??
                  DEFAULT_EMPLOYEE_LIMITS.weeklyContractHours,
              })
            }
            className={`py-2 rounded-xl border text-xs font-semibold ${
              form.status === "CONTRACT"
                ? "bg-emerald-500/20 border-emerald-500 text-emerald-800 dark:text-emerald-300"
                : "bg-subtle border-border text-fg-muted"
            }`}
          >
            Sous contrat (CDI / CDD)
          </button>
          <button
            type="button"
            onClick={() =>
              setForm({
                ...form,
                status: "EXTRA",
                weeklyContractHours: null,
              })
            }
            className={`py-2 rounded-xl border text-xs font-semibold ${
              form.status === "EXTRA"
                ? "bg-amber-500/20 border-amber-500 text-amber-800 dark:text-amber-300"
                : "bg-subtle border-border text-fg-muted"
            }`}
          >
            EXTRA (sans contrat)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {form.status === "CONTRACT" && (
          <div>
            <label className="block text-[11px] text-fg-muted mb-1">
              Contrat / sem.
            </label>
            <input
              type="number"
              min="1"
              max="60"
              value={
                form.weeklyContractHours ??
                DEFAULT_EMPLOYEE_LIMITS.weeklyContractHours
              }
              onChange={(e) =>
                setForm({
                  ...form,
                  weeklyContractHours: Number(e.target.value),
                })
              }
              className="w-full rp-input"
            />
          </div>
        )}
        <div>
          <label className="block text-[11px] text-fg-muted mb-1">
            Max / jour (h)
          </label>
          <input
            type="number"
            min="1"
            max="16"
            value={form.maxHoursPerDay}
            onChange={(e) =>
              setForm({
                ...form,
                maxHoursPerDay: Number(e.target.value),
              })
            }
            className="w-full rp-input"
          />
        </div>
        <div>
          <label className="block text-[11px] text-fg-muted mb-1">
            Max / sem. (h)
          </label>
          <input
            type="number"
            min="1"
            max="70"
            value={form.maxHoursPerWeek}
            onChange={(e) =>
              setForm({
                ...form,
                maxHoursPerWeek: Number(e.target.value),
              })
            }
            className="w-full rp-input"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs text-fg-muted mb-2">
          Postes maîtrisés (cliquez pour ajouter/retirer)
        </label>
        <div className="flex flex-wrap gap-1.5">
          {roles.map((r) => {
            const active = sortedFormSkills.some((s) => s.roleId === r.id);
            return (
              <button
                type="button"
                key={r.id}
                onClick={() => handleToggleSkill(r.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                  active
                    ? "text-fg"
                    : "bg-subtle border-border text-fg-muted hover:border-border-strong"
                }`}
                style={
                  active
                    ? {
                        backgroundColor: `${r.color}30`,
                        borderColor: r.color,
                        color: r.color,
                      }
                    : undefined
                }
              >
                {r.name}
              </button>
            );
          })}
        </div>
      </div>

      {sortedFormSkills.length > 0 && (
        <div className="rp-card-subtle p-3 space-y-2">
          <div className="text-[11px] font-semibold text-fg-secondary">
            Ordre de priorité (utilisé lors de l'auto-planification)
          </div>
          {sortedFormSkills.map((sk, idx) => {
            const r = rolesMap[sk.roleId];
            if (!r) return null;
            return (
              <div
                key={sk.roleId}
                className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-surface border border-border"
              >
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-indigo-400">#{idx + 1}</span>
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: r.color }}
                  />
                  <span className="text-fg font-medium">{r.name}</span>
                  <span className="text-[10px] text-slate-500">
                    ({r.department})
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveSkill(idx, -1)}
                    aria-label={`Monter la priorité de ${r.name}`}
                    className="p-1 rounded hover:bg-hover text-fg-muted disabled:opacity-30"
                    title="Monter"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sortedFormSkills.length - 1}
                    onClick={() => handleMoveSkill(idx, 1)}
                    aria-label={`Descendre la priorité de ${r.name}`}
                    className="p-1 rounded hover:bg-hover text-fg-muted disabled:opacity-30"
                    title="Descendre"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {sortedFormSkills.length === 0 && (
        <p className="text-xs text-rose-400">
          Sélectionnez au moins un poste maîtrisé.
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-xl text-xs font-medium text-fg-secondary hover:bg-hover"
        >
          Annuler
        </button>
        <button
          type="submit"
          disabled={sortedFormSkills.length === 0}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40"
        >
          {isCreate ? "Créer l'équipier" : "Enregistrer la fiche"}
        </button>
      </div>
    </form>
  );
}
