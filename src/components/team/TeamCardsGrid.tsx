import { FALLBACK_ROLE_COLOR } from "../../styles/palette";
import { getFixedRestDaysFromSchedule } from "../../domain/fixedSchedule";
import type { Employee, RolesMap } from "../../types";
import { formatDepartmentLabel } from "../../utils/labels";
import { formatHours } from "../../utils/time";
import { EmployeeStatusBadge } from "../EmployeeStatusBadge";
import {
  ContractDeltaBadge,
  EmployeeRowActions,
  FixedRestDaysPills,
} from "./TeamMemberParts";
import {
  getContractDelta,
  getEmployeePrimaryRole,
  isEmployeeManager,
} from "./teamHelpers";

interface TeamCardsGridProps {
  employees: Employee[];
  rolesMap: RolesMap;
  employeeHours: Record<string, number>;
  weekFactor: number;
  onEditEmployee: (employee: Employee) => void;
  onDeleteEmployee: (employeeId: string) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

export function TeamCardsGrid({
  employees,
  rolesMap,
  employeeHours,
  weekFactor,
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
        const primaryRole = getEmployeePrimaryRole(emp, rolesMap);
        const dept = primaryRole?.department ?? "SALLE";
        const manager = isEmployeeManager(emp, rolesMap);
        const planned = employeeHours[emp.id] ?? 0;
        const delta = getContractDelta(emp, planned, weekFactor);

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
                      color: primaryRole?.color ?? "var(--rp-text-secondary)",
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
                      <EmployeeStatusBadge employee={emp} isManager={manager} />
                    </div>
                    <p className="text-[11px] text-fg-muted mt-0.5">
                      Pôle {formatDepartmentLabel(dept)} ·{" "}
                      {formatHours(planned)}
                      {delta !== null && (
                        <ContractDeltaBadge
                          delta={delta}
                          parenthesized
                          className="ml-1.5"
                        />
                      )}
                    </p>
                  </div>
                </button>

                <EmployeeRowActions
                  employee={emp}
                  onEdit={onEditEmployee}
                  onDelete={onDeleteEmployee}
                />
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
              {(() => {
                const restDays = getFixedRestDaysFromSchedule(
                  emp.fixedSchedule,
                );
                return (
                  restDays.length > 0 && (
                    <div className="flex items-center gap-1">
                      <span className="mr-1">Repos fixes :</span>
                      <FixedRestDaysPills fixedRestDays={restDays} />
                    </div>
                  )
                );
              })()}
            </div>
          </div>
        );
      })}
    </div>
  );
}
