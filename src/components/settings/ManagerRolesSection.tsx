import type { Role } from "../../types";
import { formatDepartmentLabel } from "../../utils/labels";

interface ManagerRolesSectionProps {
  roles: Role[];
  updateRole: (roleId: string, patch: Partial<Role>) => void;
}

export function ManagerRolesSection({
  roles,
  updateRole,
}: ManagerRolesSectionProps) {
  return (
    <div className="rp-card p-5 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-fg">Postes de responsable</h3>
        <p className="text-[11px] text-fg-muted">
          Activez le badge « Responsable » sur les postes d'encadrement pour les
          filtrer facilement dans l'onglet Équipe.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {roles.map((role) => {
          const active = Boolean(role.isManager);
          return (
            <label
              key={role.id}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                active
                  ? "bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-800 dark:text-indigo-200"
                  : "bg-subtle border-border text-fg-muted hover:border-border-strong"
              }`}
            >
              <input
                type="checkbox"
                checked={active}
                onChange={(e) =>
                  updateRole(role.id, { isManager: e.target.checked })
                }
                className="rounded border-slate-400 accent-indigo-600"
              />
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: role.color }}
              />
              <span>{role.name}</span>
              <span className="text-[10px] opacity-70">
                ({formatDepartmentLabel(role.department)})
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
