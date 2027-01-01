import { Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { DEFAULT_EMPLOYEE_LIMITS } from "../../data/defaults";
import type { Employee, EmployeeStatus, Role } from "../../types";

export interface OnboardingEmployeeInput {
  firstName: string;
  lastName: string;
  status: EmployeeStatus;
  weeklyContractHours: number | null;
  roleId: string;
}

interface TeamStepProps {
  employees: Employee[];
  availableRoles: Role[];
  onAddEmployee: (input: OnboardingEmployeeInput) => void;
  onRemoveEmployee: (empId: string) => void;
  onAssignEmployeeRole: (empId: string, roleId: string) => void;
}

export function TeamStep({
  employees,
  availableRoles,
  onAddEmployee,
  onRemoveEmployee,
  onAssignEmployeeRole,
}: TeamStepProps) {
  const [empFirstName, setEmpFirstName] = useState<string>("");
  const [empLastName, setEmpLastName] = useState<string>("");
  const [empStatus, setEmpStatus] = useState<EmployeeStatus>("CONTRACT");
  const [empHours, setEmpHours] = useState<number>(35);
  const [empRoleId, setEmpRoleId] = useState<string>("");

  const effectiveEmpRoleId = availableRoles.some((r) => r.id === empRoleId)
    ? empRoleId
    : (availableRoles[0]?.id ?? "");

  const handleSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const first = empFirstName.trim();
    const last = empLastName.trim();
    const chosenRoleId = effectiveEmpRoleId;
    if (!first || !last || !chosenRoleId) return;

    onAddEmployee({
      firstName: first,
      lastName: last,
      status: empStatus,
      weeklyContractHours:
        empStatus === "CONTRACT"
          ? Number(empHours) || DEFAULT_EMPLOYEE_LIMITS.weeklyContractHours
          : null,
      roleId: chosenRoleId,
    });
    setEmpFirstName("");
    setEmpLastName("");
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-fg-muted">
        Ajoutez vos premiers équipiers maintenant, ou laissez vide pour démarrer
        avec une base totalement vierge.
      </p>

      <form
        onSubmit={handleSubmit}
        className="p-3.5 rounded-xl bg-subtle border border-border space-y-2.5"
      >
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            placeholder="Prénom"
            value={empFirstName}
            onChange={(e) => setEmpFirstName(e.target.value)}
            className="px-3 py-2 rounded-lg bg-surface border border-border-strong text-xs text-fg placeholder:text-slate-500"
          />
          <input
            type="text"
            placeholder="Nom"
            value={empLastName}
            onChange={(e) => setEmpLastName(e.target.value)}
            className="px-3 py-2 rounded-lg bg-surface border border-border-strong text-xs text-fg placeholder:text-slate-500"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <select
            value={empStatus}
            onChange={(e) => setEmpStatus(e.target.value as EmployeeStatus)}
            className="px-2.5 py-2 rounded-lg bg-surface border border-border-strong text-xs text-fg"
          >
            <option value="CONTRACT">Contrat</option>
            <option value="EXTRA">Extra</option>
          </select>
          {empStatus === "CONTRACT" ? (
            <input
              type="number"
              min={1}
              max={60}
              value={empHours}
              onChange={(e) => setEmpHours(Number(e.target.value))}
              className="px-2.5 py-2 rounded-lg bg-surface border border-border-strong text-xs text-fg"
              placeholder="h/sem."
            />
          ) : (
            <div className="px-2.5 py-2 rounded-lg bg-surface/60 border border-border text-[11px] text-slate-500 flex items-center">
              Sans contrat
            </div>
          )}
          <select
            value={effectiveEmpRoleId}
            onChange={(e) => setEmpRoleId(e.target.value)}
            className="px-2.5 py-2 rounded-lg bg-surface border border-border-strong text-xs text-fg"
          >
            {availableRoles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="w-full py-2 rounded-lg bg-muted hover:bg-indigo-600 hover:text-white text-xs font-semibold text-fg transition-colors inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Ajouter à l'équipe
        </button>
      </form>

      {employees.length === 0 ? (
        <div className="p-4 rounded-xl bg-subtle border border-dashed border-border text-center text-xs text-slate-500">
          Aucun équipier ajouté — vous commencerez sur un planning vierge.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
          {employees.map((emp) => {
            const role = availableRoles.find(
              (r) => r.id === emp.skills[0]?.roleId,
            );
            return (
              <div
                key={emp.id}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-subtle border border-border text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-fg">
                    {emp.firstName} {emp.lastName}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-fg-secondary">
                    {emp.status === "EXTRA"
                      ? "EXTRA"
                      : `${emp.weeklyContractHours}h`}
                  </span>
                  {role ? (
                    <span
                      className="text-[10px] font-medium"
                      style={{ color: role.color }}
                    >
                      {role.name}
                    </span>
                  ) : (
                    <select
                      aria-label={`Choisir un poste pour ${emp.firstName} ${emp.lastName}`}
                      value=""
                      onChange={(e) =>
                        onAssignEmployeeRole(emp.id, e.target.value)
                      }
                      className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                    >
                      <option value="" disabled>
                        Poste retiré — choisir...
                      </option>
                      {availableRoles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveEmployee(emp.id)}
                  aria-label={`Supprimer ${emp.firstName} ${emp.lastName}`}
                  className="p-1 text-slate-500 hover:text-rose-400"
                  title="Supprimer cet équipier"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
