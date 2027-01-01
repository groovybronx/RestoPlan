import { Pin, PinOff } from "lucide-react";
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
import { DepartmentSectionLabel } from "./DepartmentSectionLabel";
import { EmployeeDayCell } from "./EmployeeDayCell";
import { EmployeeIdentityButton } from "./EmployeeIdentityButton";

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
  hiddenEmployeeIds: ReadonlySet<string>;
  onToggleEmployeeVisibility: (employeeId: string) => void;
  onToggleShiftLock?: (shiftId: string) => void;
  onToggleEmployeeWeekLock?: (employeeId: string) => void;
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
  hiddenEmployeeIds,
  onToggleEmployeeVisibility,
  onToggleShiftLock,
  onToggleEmployeeWeekLock,
  onCellClick,
  onOpenEmployeeDetail,
}: EmployeeDepartmentRowsProps) {
  if (employees.length === 0) return null;

  const visibleCount = employees.filter(
    (e) => !hiddenEmployeeIds.has(e.id),
  ).length;

  return (
    <Fragment>
      <tr className="bg-subtle">
        <td
          colSpan={9}
          className="px-3 py-1.5 border-b border-border text-[10px] font-bold uppercase tracking-wider text-fg-muted"
        >
          <DepartmentSectionLabel
            department={department}
            label={label}
            count={employees.length}
            visibleCount={visibleCount}
          />
        </td>
      </tr>
      {employees.map((emp) => {
        const isVisible = !hiddenEmployeeIds.has(emp.id);
        const workedHours = employeeHours[emp.id] ?? 0;
        const contract = emp.weeklyContractHours;
        const delta = contract !== null ? workedHours - contract : null;
        const fullName = `${emp.firstName} ${emp.lastName}`;
        const empWeekShifts = weekDates.flatMap(
          (d) => shiftsByEmpDate.get(`${emp.id}_${d.iso}`) ?? [],
        );
        const hasWeekShifts = empWeekShifts.length > 0;
        const allWeekShiftsLocked =
          hasWeekShifts && empWeekShifts.every((s) => s.isLocked === true);
        const anyWeekShiftLocked = empWeekShifts.some(
          (s) => s.isLocked === true,
        );

        return (
          <tr
            key={emp.id}
            className={
              isVisible
                ? "bg-surface hover:bg-hover/25 transition-colors"
                : "bg-subtle/35 print:hidden transition-colors"
            }
          >
            {/* Sticky left employee info + visibility toggle */}
            <th
              scope="row"
              className="sticky left-0 z-10 bg-surface border-r border-b border-border p-0 text-left align-middle hover:bg-hover transition-colors min-w-[235px] max-w-[255px]"
            >
              <div className="flex items-center">
                <div
                  className={`flex-1 min-w-0 transition-opacity ${isVisible ? "" : "opacity-45"}`}
                >
                  <EmployeeIdentityButton
                    employee={emp}
                    department={department}
                    onClick={() => onOpenEmployeeDetail(emp.id)}
                  />
                </div>
                {onToggleEmployeeWeekLock && (
                  <button
                    type="button"
                    disabled={isWeekPublished || !hasWeekShifts}
                    aria-label={
                      allWeekShiftsLocked
                        ? `Désépingler les créneaux de ${fullName} sur la semaine`
                        : `Épingler tous les créneaux de ${fullName} sur la semaine`
                    }
                    title={
                      !hasWeekShifts
                        ? "Aucun créneau cette semaine"
                        : allWeekShiftsLocked
                          ? "Tous les créneaux sont épinglés — Cliquer pour désépingler"
                          : "Épingler toute la semaine de cet équipier (protégé de l'auto-planning)"
                    }
                    onClick={() => onToggleEmployeeWeekLock(emp.id)}
                    className={`no-print mr-1.5 shrink-0 p-1 rounded-md border transition-colors ${
                      isWeekPublished || !hasWeekShifts
                        ? "border-transparent text-fg-muted/30 cursor-not-allowed"
                        : allWeekShiftsLocked
                          ? "bg-amber-100 border-amber-400/80 text-amber-800 dark:bg-amber-900/50 dark:border-amber-500/70 dark:text-amber-300"
                          : anyWeekShiftLocked
                            ? "bg-amber-50 border-amber-300/70 text-amber-700 dark:bg-amber-900/25 dark:border-amber-600/50 dark:text-amber-300"
                            : "border-transparent text-fg-muted hover:text-amber-700 hover:bg-amber-50 dark:hover:text-amber-300 dark:hover:bg-amber-900/30"
                    }`}
                  >
                    {allWeekShiftsLocked ? (
                      <PinOff className="w-3.5 h-3.5" />
                    ) : (
                      <Pin className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={isVisible}
                  aria-label={
                    isVisible
                      ? `Masquer les shifts de ${fullName}`
                      : `Afficher les shifts de ${fullName}`
                  }
                  title={
                    isVisible
                      ? "Masquer les shifts de cet équipier"
                      : "Afficher les shifts de cet équipier"
                  }
                  onClick={() => onToggleEmployeeVisibility(emp.id)}
                  className={`no-print mr-2.5 shrink-0 relative inline-flex h-4 w-7 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 ${
                    isVisible
                      ? "bg-indigo-600 dark:bg-indigo-500"
                      : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform ${
                      isVisible ? "translate-x-3.5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
            </th>

            {/* Day cells */}
            {isVisible
              ? weekDates.map((d) => {
                  const openServices = activeServices.filter(
                    (svc) => getHalfDayConfig(d.dayOfWeek, svc).isOpen,
                  );
                  const isOpen = openServices.length > 0;
                  const isLocked = isWeekPublished || lockedDateSet.has(d.iso);
                  const shifts =
                    shiftsByEmpDate.get(`${emp.id}_${d.iso}`) ?? [];
                  const block =
                    openServices.length > 0
                      ? getEmployeeSlotBlockReason(
                          absences,
                          emp.id,
                          d.iso,
                          d.dayOfWeek,
                          emp.fixedSchedule,
                          undefined,
                          openServices,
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
                      onToggleShiftLock={onToggleShiftLock}
                    />
                  );
                })
              : weekDates.map((d) => (
                  <td
                    key={d.iso}
                    className="border-r border-b border-border bg-subtle/30 h-11"
                  />
                ))}

            {/* Sticky right Total column */}
            <td className="sticky right-0 z-10 bg-surface border-l border-b border-border px-3 py-2 text-right align-middle min-w-[100px]">
              {isVisible ? (
                <>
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
                    <div className="text-[10px] text-fg-muted mt-0.5">
                      Extra
                    </div>
                  )}
                </>
              ) : (
                <div className="text-[11px] text-fg-muted/50 tabular-nums">
                  —
                </div>
              )}
            </td>
          </tr>
        );
      })}
    </Fragment>
  );
}
