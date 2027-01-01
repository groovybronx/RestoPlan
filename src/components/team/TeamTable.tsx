import { getFixedRestDaysFromSchedule } from "../../domain/fixedSchedule";
import { FALLBACK_ROLE_COLOR } from "../../styles/palette";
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
  getPeriodContractHours,
  isEmployeeManager,
} from "./teamHelpers";

interface TeamTableProps {
  employees: Employee[];
  rolesMap: RolesMap;
  employeeHours: Record<string, number>;
  weekFactor: number;
  onEditEmployee: (employee: Employee) => void;
  onDeleteEmployee: (employeeId: string) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

export function TeamTable({
  employees,
  rolesMap,
  employeeHours,
  weekFactor,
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
              <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                Planifié / Contrat
              </th>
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
              const periodContractHours = getPeriodContractHours(
                emp,
                weekFactor,
              );
              const delta = getContractDelta(emp, planned, weekFactor);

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
                      <EmployeeStatusBadge employee={emp} isManager={manager} />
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
                        · {formatDepartmentLabel(dept)}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="inline-grid grid-cols-[4rem_4.75rem_4.5rem] items-baseline gap-x-1.5 tabular-nums">
                      <span className="font-semibold text-fg text-right">
                        {formatHours(planned)}
                      </span>
                      <span className="text-slate-500">
                        {periodContractHours !== null
                          ? `/ ${formatHours(periodContractHours)}`
                          : ""}
                      </span>
                      <span className="text-right">
                        {delta !== null && (
                          <ContractDeltaBadge
                            delta={delta}
                            className="text-[11px]"
                          />
                        )}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-[11px] text-fg-muted">
                    {emp.maxHoursPerDay}h/j · {emp.maxHoursPerWeek}h/s
                  </td>
                  <td className="py-2.5 px-3">
                    {(() => {
                      const restDays = getFixedRestDaysFromSchedule(
                        emp.fixedSchedule,
                      );
                      return restDays.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          <FixedRestDaysPills fixedRestDays={restDays} />
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      );
                    })()}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <EmployeeRowActions
                      employee={emp}
                      onEdit={onEditEmployee}
                      onDelete={onDeleteEmployee}
                      iconSize="w-3.5 h-3.5"
                    />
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
