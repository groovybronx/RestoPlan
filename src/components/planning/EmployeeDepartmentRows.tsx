import { Utensils, Wine } from "lucide-react";
import { Fragment } from "react";
import { getEmployeeSlotBlockReason } from "../../domain/absences";
import type { HalfDayConfigGetter } from "../../domain/analytics";
import type {
  Absence,
  DateInfo,
  Department,
  Employee,
  RolesMap,
  ServiceType,
  Shift,
} from "../../types";
import { formatHoursHHMM } from "../../utils/time";
import { EmployeeDayCell } from "./EmployeeDayCell";
import { getAvatarTone, getInitials } from "./employeeGridHelpers";

export interface EmployeeDepartmentRowsProps {
  label: string;
  department: Department;
  employees: Employee[];
  weekDates: DateInfo[];
  todayIso: string;
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  isWeekPublished: boolean;
  lockedDateSet: ReadonlySet<string>;
  shiftsByEmpDate: ReadonlyMap<string, Shift[]>;
  absences: Absence[];
  rolesMap: RolesMap;
  conflictKeys: ReadonlySet<string>;
  employeeHours: Readonly<Record<string, number>>;
  onCellClick: (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
    existingShift: Shift | null,
  ) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

export function EmployeeDepartmentRows({
  label,
  department,
  employees,
  weekDates,
  todayIso,
  activeServices,
  getHalfDayConfig,
  isWeekPublished,
  lockedDateSet,
  shiftsByEmpDate,
  absences,
  rolesMap,
  conflictKeys,
  employeeHours,
  onCellClick,
  onOpenEmployeeDetail,
}: EmployeeDepartmentRowsProps) {
  if (employees.length === 0) return null;

  return (
    <Fragment>
      <tr className="bg-subtle">
        <td
          colSpan={9}
          className="px-3 py-1.5 border-b border-border text-[10px] font-bold uppercase tracking-wider text-fg-muted"
        >
          <span className="inline-flex items-center gap-1.5">
            {department === "SALLE" ? (
              <Wine className="w-3 h-3 text-sky-500" />
            ) : (
              <Utensils className="w-3 h-3 text-amber-500" />
            )}
            {label} · {employees.length}
          </span>
        </td>
      </tr>
      {employees.map((emp) => {
        const workedHours = employeeHours[emp.id] ?? 0;
        const contract = emp.weeklyContractHours;
        const delta = contract !== null ? workedHours - contract : null;

        return (
          <tr
            key={emp.id}
            className="bg-surface hover:bg-hover/25 transition-colors"
          >
            {/* Sticky left employee info */}
            <th
              scope="row"
              className="sticky left-0 z-10 bg-surface border-r border-b border-border p-0 text-left align-middle hover:bg-hover transition-colors min-w-[200px] max-w-[220px]"
            >
              <button
                type="button"
                onClick={() => onOpenEmployeeDetail(emp.id)}
                className="w-full h-full px-3 py-2 text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
              >
                <div
                  className={`w-8 h-8 rounded-full border text-[11px] font-bold flex items-center justify-center shrink-0 ${getAvatarTone(department)}`}
                >
                  {getInitials(emp)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-semibold text-fg truncate leading-tight">
                    {emp.firstName} {emp.lastName}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[10px] font-medium text-fg-muted">
                      {emp.status === "EXTRA"
                        ? "Extra"
                        : contract !== null
                          ? `${contract}h`
                          : "Contrat"}
                    </span>
                  </div>
                </div>
              </button>
            </th>

            {/* Day cells */}
            {weekDates.map((d) => {
              const openServices = activeServices.filter(
                (svc) => getHalfDayConfig(d.dayOfWeek, svc).isOpen,
              );
              const isOpen = openServices.length > 0;
              const isLocked = isWeekPublished || lockedDateSet.has(d.iso);
              const shifts = shiftsByEmpDate.get(`${emp.id}_${d.iso}`) ?? [];
              const block =
                openServices.length > 0
                  ? getEmployeeSlotBlockReason(
                      absences,
                      emp.id,
                      d.iso,
                      d.dayOfWeek,
                      emp.fixedRestDays,
                    )
                  : null;

              return (
                <EmployeeDayCell
                  key={d.iso}
                  emp={emp}
                  dateInfo={d}
                  isToday={d.iso === todayIso}
                  isLocked={isLocked}
                  isOpen={isOpen}
                  shifts={shifts}
                  rolesMap={rolesMap}
                  conflictKeys={conflictKeys}
                  block={block}
                  activeServices={activeServices}
                  onCellClick={onCellClick}
                />
              );
            })}

            {/* Sticky right Total column */}
            <td className="sticky right-0 z-10 bg-surface border-l border-b border-border px-3 py-2 text-right align-middle min-w-[100px]">
              <div className="text-[12px] font-bold text-fg tabular-nums">
                {formatHoursHHMM(workedHours)}
              </div>
              {delta !== null ? (
                <div
                  className={`text-[10px] font-semibold tabular-nums mt-0.5 ${
                    Math.abs(delta) < 0.05
                      ? "text-emerald-600 dark:text-emerald-400"
                      : delta > 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-blue-600 dark:text-blue-400"
                  }`}
                >
                  {Math.abs(delta) < 0.05
                    ? "OK"
                    : delta > 0
                      ? `+ ${formatHoursHHMM(delta)}`
                      : `- ${formatHoursHHMM(delta)}`}
                </div>
              ) : (
                <div className="text-[10px] text-fg-muted mt-0.5">Extra</div>
              )}
            </td>
          </tr>
        );
      })}
    </Fragment>
  );
}
