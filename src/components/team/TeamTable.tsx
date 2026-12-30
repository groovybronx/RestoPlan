import { Edit3, ShieldCheck, Trash2 } from "lucide-react";
import { FALLBACK_ROLE_COLOR } from "../../styles/palette";
import type { Employee, RolesMap } from "../../types";
import { DAYS, formatHours } from "../../utils/time";
import {
  formatSignedHours,
  getContractDelta,
  getEmployeePrimaryRole,
  isEmployeeManager,
} from "./teamHelpers";

interface TeamTableProps {
  employees: Employee[];
  rolesMap: RolesMap;
  employeeHours: Record<string, number>;
  onEditEmployee: (employee: Employee) => void;
  onDeleteEmployee: (employeeId: string) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

export function TeamTable({
  employees,
  rolesMap,
  employeeHours,
  onEditEmployee,
  onDeleteEmployee,
  onOpenEmployeeDetail,
}: TeamTableProps) {
  return (
    <div className="rp-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-subtle border-b border-border text-[11px] text-fg-muted">
              <th className="py-2.5 px-4 font-semibold">Équipier</th>
              <th className="py-2.5 px-3 font-semibold">Statut</th>
              <th className="py-2.5 px-3 font-semibold">Secteur / Poste</th>
              <th className="py-2.5 px-3 font-semibold">Planifié / Contrat</th>
              <th className="py-2.5 px-3 font-semibold">Plafonds</th>
              <th className="py-2.5 px-3 font-semibold">Repos fixes</th>
              <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70 text-xs">
            {employees.map((emp) => {
              const primaryRole = getEmployeePrimaryRole(emp, rolesMap);
              const dept = primaryRole?.department ?? "SALLE";
              const manager = isEmployeeManager(emp, rolesMap);
              const planned = employeeHours[emp.id] ?? 0;
              const delta = getContractDelta(emp, planned);

              return (
                <tr
                  key={emp.id}
                  className="hover:bg-hover/40 transition-colors"
                >
                  <td className="py-2.5 px-4">
                    <button
                      onClick={() => onOpenEmployeeDetail(emp.id)}
                      className="font-semibold text-fg hover:underline text-left"
                    >
                      {emp.firstName} {emp.lastName}
                    </button>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex flex-wrap items-center gap-1">
                      {emp.status === "EXTRA" ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                          EXTRA
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                          {emp.weeklyContractHours}h
                        </span>
                      )}
                      {manager && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-800 dark:text-indigo-300">
                          <ShieldCheck className="w-3 h-3" />
                          Resp.
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            primaryRole?.color ?? FALLBACK_ROLE_COLOR,
                        }}
                      />
                      <span className="font-medium text-fg">
                        {primaryRole?.name ?? "—"}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        · {dept === "CUISINE" ? "Cuisine" : "Salle"}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="font-semibold text-fg">
                      {formatHours(planned)}
                    </span>
                    {emp.weeklyContractHours && (
                      <span className="text-slate-500">
                        {" "}
                        / {emp.weeklyContractHours}h
                      </span>
                    )}
                    {delta !== null && (
                      <span
                        className={`ml-1.5 text-[11px] font-semibold ${
                          delta > 0
                            ? "text-amber-700 dark:text-amber-300"
                            : delta < 0
                              ? "text-sky-700 dark:text-sky-300"
                              : "text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {formatSignedHours(delta)}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-[11px] text-fg-muted">
                    {emp.maxHoursPerDay}h/j · {emp.maxHoursPerWeek}h/s
                  </td>
                  <td className="py-2.5 px-3">
                    {emp.fixedRestDays && emp.fixedRestDays.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {emp.fixedRestDays.map((dayIdx) => (
                          <span
                            key={dayIdx}
                            className="px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[10px] font-semibold"
                          >
                            {DAYS[dayIdx]?.short.slice(0, 2)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEditEmployee(emp)}
                        aria-label={`Modifier ${emp.firstName} ${emp.lastName}`}
                        className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-hover"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEmployee(emp.id)}
                        aria-label={`Supprimer ${emp.firstName} ${emp.lastName}`}
                        className="p-1.5 rounded-lg text-fg-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
