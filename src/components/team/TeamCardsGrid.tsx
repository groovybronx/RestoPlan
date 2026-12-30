import { Edit3, ShieldCheck, Trash2 } from "lucide-react";
import {
  FALLBACK_ROLE_COLOR,
  FALLBACK_ROLE_TEXT_COLOR,
} from "../../styles/palette";
import type { Employee, RolesMap } from "../../types";
import { DAYS, formatHours } from "../../utils/time";
import {
  formatSignedHours,
  getContractDelta,
  isEmployeeManager,
} from "./teamHelpers";

interface TeamCardsGridProps {
  employees: Employee[];
  rolesMap: RolesMap;
  employeeHours: Record<string, number>;
  onEditEmployee: (employee: Employee) => void;
  onDeleteEmployee: (employeeId: string) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

export function TeamCardsGrid({
  employees,
  rolesMap,
  employeeHours,
  onEditEmployee,
  onDeleteEmployee,
  onOpenEmployeeDetail,
}: TeamCardsGridProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {employees.map((emp) => {
        const sortedSkills = [...emp.skills].sort(
          (a, b) => a.priority - b.priority,
        );
        const primaryRole = sortedSkills[0]
          ? rolesMap[sortedSkills[0].roleId]
          : undefined;
        const dept = primaryRole?.department ?? "SALLE";
        const manager = isEmployeeManager(emp, rolesMap);
        const planned = employeeHours[emp.id] ?? 0;
        const delta = getContractDelta(emp, planned);

        return (
          <div
            key={emp.id}
            className="rp-card p-4 hover:border-border-strong transition-all flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <button
                  onClick={() => onOpenEmployeeDetail(emp.id)}
                  className="flex items-center gap-3 text-left"
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shadow-inner shrink-0"
                    style={{
                      backgroundColor: `${primaryRole?.color ?? FALLBACK_ROLE_COLOR}26`,
                      color: primaryRole?.color ?? FALLBACK_ROLE_TEXT_COLOR,
                      border: `1px solid ${primaryRole?.color ?? FALLBACK_ROLE_COLOR}55`,
                    }}
                  >
                    {emp.firstName[0]}
                    {emp.lastName[0]}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-bold text-fg hover:underline">
                        {emp.firstName} {emp.lastName}
                      </h3>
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
                    <p className="text-[11px] text-fg-muted mt-0.5">
                      Pôle {dept === "CUISINE" ? "Cuisine" : "Salle"} ·{" "}
                      {formatHours(planned)}
                      {delta !== null && (
                        <span
                          className={`ml-1.5 font-semibold ${
                            delta > 0
                              ? "text-amber-700 dark:text-amber-300"
                              : delta < 0
                                ? "text-sky-700 dark:text-sky-300"
                                : "text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          ({formatSignedHours(delta)})
                        </span>
                      )}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEditEmployee(emp)}
                    aria-label={`Modifier ${emp.firstName} ${emp.lastName}`}
                    className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-hover"
                    title="Modifier"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEmployee(emp.id)}
                    aria-label={`Supprimer ${emp.firstName} ${emp.lastName}`}
                    className="p-1.5 rounded-lg text-fg-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10"
                    title="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {sortedSkills.map((sk, idx) => {
                  const role = rolesMap[sk.roleId];
                  if (!role) return null;
                  return (
                    <span
                      key={sk.roleId}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium"
                      style={{
                        backgroundColor: `${role.color}1F`,
                        color: role.color,
                        border: `1px solid ${role.color}45`,
                      }}
                    >
                      <span className="font-bold opacity-80">#{idx + 1}</span>
                      {role.name}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-border/80 space-y-2 text-[11px] text-fg-muted">
              <div className="flex items-center justify-between">
                <span>
                  Max jour :{" "}
                  <strong className="text-fg">{emp.maxHoursPerDay}h</strong>
                </span>
                <span>
                  Max semaine :{" "}
                  <strong className="text-fg">{emp.maxHoursPerWeek}h</strong>
                </span>
              </div>
              {emp.fixedRestDays && emp.fixedRestDays.length > 0 && (
                <div className="flex items-center gap-1">
                  <span className="mr-1">Repos fixes :</span>
                  {emp.fixedRestDays.map((dayIdx) => (
                    <span
                      key={dayIdx}
                      className="px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[10px] font-semibold"
                    >
                      {DAYS[dayIdx]?.short.slice(0, 2)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
