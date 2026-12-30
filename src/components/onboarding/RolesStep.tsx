import { Plus, Trash2, Utensils, Wine } from "lucide-react";
import { type FormEvent, useState } from "react";
import { DEFAULT_ROLES } from "../../data/defaults";
import type { Department, Role } from "../../types";

interface RolesStepProps {
  selectedRoleIds: Set<string>;
  customRoles: Role[];
  availableRolesCount: number;
  onToggleDefaultRole: (roleId: string) => void;
  onAddCustomRole: (name: string, department: Department) => void;
  onRemoveCustomRole: (roleId: string) => void;
}

export function RolesStep({
  selectedRoleIds,
  customRoles,
  availableRolesCount,
  onToggleDefaultRole,
  onAddCustomRole,
  onRemoveCustomRole,
}: RolesStepProps) {
  const [newRoleName, setNewRoleName] = useState<string>("");
  const [newRoleDept, setNewRoleDept] = useState<Department>("SALLE");

  const handleSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const trimmed = newRoleName.trim();
    if (!trimmed) return;
    onAddCustomRole(trimmed, newRoleDept);
    setNewRoleName("");
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-fg-muted">
        Sélectionnez les postes de votre établissement ou ajoutez-en de
        nouveaux. Vous pourrez modifier ces postes plus tard.
      </p>

      {(["SALLE", "CUISINE"] as const).map((dept) => {
        const Icon = dept === "SALLE" ? Wine : Utensils;
        const deptDefaults = DEFAULT_ROLES.filter((r) => r.department === dept);
        const deptCustom = customRoles.filter((r) => r.department === dept);
        return (
          <div
            key={dept}
            className="p-3.5 rounded-xl bg-subtle border border-border space-y-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-fg-secondary">
              <Icon className="w-3.5 h-3.5 text-indigo-400" />
              {dept === "SALLE" ? "Salle & Bar" : "Cuisine & Plonge"}
            </div>
            <div className="flex flex-wrap gap-2">
              {deptDefaults.map((role) => {
                const active = selectedRoleIds.has(role.id);
                return (
                  <button
                    type="button"
                    key={role.id}
                    onClick={() => onToggleDefaultRole(role.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      active
                        ? "text-fg"
                        : "bg-surface border-border text-slate-500"
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: `${role.color}28`,
                            borderColor: role.color,
                            color: role.color,
                          }
                        : undefined
                    }
                  >
                    {active ? "✓ " : ""}
                    {role.name}
                  </button>
                );
              })}
              {deptCustom.map((role) => (
                <span
                  key={role.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border"
                  style={{
                    backgroundColor: `${role.color}28`,
                    borderColor: role.color,
                    color: role.color,
                  }}
                >
                  {role.name}
                  <button
                    type="button"
                    onClick={() => onRemoveCustomRole(role.id)}
                    aria-label={`Retirer le poste ${role.name}`}
                    className="hover:opacity-70"
                    title="Retirer ce poste"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        );
      })}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          placeholder="Nouveau poste (ex: Pizzaiolo, Sommelier...)"
          value={newRoleName}
          onChange={(e) => setNewRoleName(e.target.value)}
          className="flex-1 px-3 py-2 rounded-xl bg-subtle border border-border-strong text-xs text-fg placeholder:text-slate-500"
        />
        <select
          value={newRoleDept}
          onChange={(e) => setNewRoleDept(e.target.value as Department)}
          className="px-3 py-2 rounded-xl bg-subtle border border-border-strong text-xs text-fg"
        >
          <option value="SALLE">Salle</option>
          <option value="CUISINE">Cuisine</option>
        </select>
        <button
          type="submit"
          className="rp-btn-primary inline-flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          Ajouter
        </button>
      </form>

      {availableRolesCount === 0 && (
        <p className="text-xs text-rose-400">
          Activez au moins un poste pour continuer.
        </p>
      )}
    </div>
  );
}
