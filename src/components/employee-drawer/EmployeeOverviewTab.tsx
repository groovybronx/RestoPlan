import { AlertTriangle } from "lucide-react";
import type {
  Absence,
  CalendarWeek,
  DateInfo,
  Employee,
  EmployeeFixedSchedule,
  OperationMode,
  PeriodMode,
  Role,
  RolesMap,
  ScheduleAlert,
  ServiceType,
  Shift,
} from "../../types";
import { formatHours } from "../../utils/time";
import { EmployeeFixedScheduleSection } from "./EmployeeFixedScheduleSection";
import {
  EmployeeScheduleView,
  type EmployeeScheduleViewMode,
} from "./EmployeeScheduleView";

interface EmployeeOverviewTabProps {
  employee: Employee;
  shifts: Shift[];
  absences: Absence[];
  alerts: ScheduleAlert[];
  totalHours: number;
  contractHours: number | null;
  restDays: number;
  roles: Role[];
  rolesMap: RolesMap;
  closedDays: number[];
  operationMode: OperationMode;
  activeServices: ServiceType[];
  defaultMidiStart: string;
  defaultMidiEnd: string;
  defaultSoirStart: string;
  defaultSoirEnd: string;
  periodMode: PeriodMode;
  weekDates: DateInfo[];
  monthWeeks: CalendarWeek[];
  scheduleViewMode: EmployeeScheduleViewMode;
  onScheduleViewModeChange: (mode: EmployeeScheduleViewMode) => void;
  onSaveFixedSchedule: (
    employeeId: string,
    schedule: EmployeeFixedSchedule,
    fixedRestDays: number[],
  ) => void;
  onCaptureFixedSchedule: (employeeId: string) => void;
  onApplyFixedSchedule: (employeeId: string, lockApplied: boolean) => void;
}

export function EmployeeOverviewTab({
  employee,
  shifts,
  absences,
  alerts,
  totalHours,
  contractHours,
  restDays,
  roles,
  rolesMap,
  closedDays,
  operationMode,
  activeServices,
  defaultMidiStart,
  defaultMidiEnd,
  defaultSoirStart,
  defaultSoirEnd,
  periodMode,
  weekDates,
  monthWeeks,
  scheduleViewMode,
  onScheduleViewModeChange,
  onSaveFixedSchedule,
  onCaptureFixedSchedule,
  onApplyFixedSchedule,
}: EmployeeOverviewTabProps) {
  const sortedSkills = [...employee.skills].sort(
    (a, b) => a.priority - b.priority,
  );

  return (
    <>
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rp-card-subtle p-3 text-center">
          <div className="text-[10px] text-fg-muted">Planifié</div>
          <div className="text-base font-bold text-fg mt-0.5">
            {formatHours(totalHours)}
          </div>
        </div>
        <div className="rp-card-subtle p-3 text-center">
          <div className="text-[10px] text-fg-muted">
            {employee.status === "CONTRACT" ? "Contrat" : "Max sem."}
          </div>
          <div className="text-base font-bold text-fg-secondary mt-0.5">
            {formatHours(contractHours ?? employee.maxHoursPerWeek)}
          </div>
        </div>
        <div className="rp-card-subtle p-3 text-center">
          <div className="text-[10px] text-fg-muted">Repos (sem.)</div>
          <div className="text-base font-bold text-emerald-800 dark:text-emerald-300 mt-0.5">
            {restDays}j
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            Polyvalence & Plafonds
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sortedSkills.map((sk, idx) => {
            const r = rolesMap[sk.roleId];
            if (!r) return null;
            return (
              <span
                key={sk.roleId}
                className="text-[11px] px-2 py-0.5 rounded-lg font-medium"
                style={{
                  backgroundColor: `${r.color}1F`,
                  color: r.color,
                  border: `1px solid ${r.color}45`,
                }}
              >
                #{idx + 1} {r.name}
              </span>
            );
          })}
        </div>
        <p className="text-[11px] text-fg-muted">
          Max jour :{" "}
          <strong className="text-fg">{employee.maxHoursPerDay}h</strong> · Max
          semaine :{" "}
          <strong className="text-fg">{employee.maxHoursPerWeek}h</strong>
        </p>
      </div>

      {alerts.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
            Alertes actives ({alerts.length})
          </div>
          {alerts.map((a) => (
            <div
              key={a.id}
              className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                a.severity === "ERROR"
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200"
              }`}
            >
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                  a.severity === "ERROR" ? "text-rose-400" : "text-amber-400"
                }`}
              />
              <span>{a.message}</span>
            </div>
          ))}
        </div>
      )}

      <EmployeeScheduleView
        employee={employee}
        shifts={shifts}
        absences={absences}
        totalHours={totalHours}
        rolesMap={rolesMap}
        operationMode={operationMode}
        periodMode={periodMode}
        weekDates={weekDates}
        monthWeeks={monthWeeks}
        viewMode={scheduleViewMode}
        onViewModeChange={onScheduleViewModeChange}
      />

      <EmployeeFixedScheduleSection
        employee={employee}
        roles={roles}
        rolesMap={rolesMap}
        closedDays={closedDays}
        activeServices={activeServices}
        defaultMidiStart={defaultMidiStart}
        defaultMidiEnd={defaultMidiEnd}
        defaultSoirStart={defaultSoirStart}
        defaultSoirEnd={defaultSoirEnd}
        onSaveFixedSchedule={onSaveFixedSchedule}
        onCaptureFixedSchedule={onCaptureFixedSchedule}
        onApplyFixedSchedule={onApplyFixedSchedule}
      />
    </>
  );
}
