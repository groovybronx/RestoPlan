import { Lock, LockOpen, Moon, Plus, Sun, Utensils, Wine } from "lucide-react";
import { Fragment, memo, useMemo } from "react";
import type {
  DateInfo,
  Department,
  Employee,
  PlanningMode,
  RolesMap,
  ServiceType,
  Shift,
} from "../types";
import {
  calculateDurationHours,
  formatHours,
  formatHoursHHMM,
  parseTimeToMinutes,
} from "../utils/time";

interface DayTimelineViewProps {
  dateInfo: DateInfo;
  dayShifts: Shift[];
  rolesMap: RolesMap;
  salleEmployees: Employee[];
  cuisineEmployees: Employee[];
  activeServices: ServiceType[];
  planningMode: PlanningMode;
  onPlanningModeChange: (mode: PlanningMode) => void;
  isLocked: boolean;
  isWeekPublished: boolean;
  onToggleLockDate: (dateIso: string) => void;
  onCellClick: (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
    existingShift: Shift | null,
  ) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

const START_HOUR = 8; // 08:00
const END_HOUR = 26; // 02:00 next day
const TOTAL_HOURS = END_HOUR - START_HOUR;
const TOTAL_MINUTES = TOTAL_HOURS * 60;
const HOURS_AXIS = Array.from(
  { length: TOTAL_HOURS },
  (_, i) => START_HOUR + i,
);

function formatAxisHour(hour: number): string {
  const h = hour >= 24 ? hour - 24 : hour;
  return `${String(h).padStart(2, "0")}h`;
}

function getShiftBarGeometry(
  startTime: string,
  endTime: string,
): { leftPct: number; widthPct: number } {
  const rawStart = parseTimeToMinutes(startTime);
  let rawEnd = parseTimeToMinutes(endTime);
  if (rawEnd <= rawStart) rawEnd += 24 * 60;

  let start = rawStart;
  if (start < START_HOUR * 60 && rawEnd <= 6 * 60) {
    start += 24 * 60;
    rawEnd += 24 * 60;
  }

  const clampedStart = Math.max(START_HOUR * 60, start);
  const clampedEnd = Math.min(END_HOUR * 60, rawEnd);
  const offset = clampedStart - START_HOUR * 60;
  const span = Math.max(30, clampedEnd - clampedStart);

  return {
    leftPct: (offset / TOTAL_MINUTES) * 100,
    widthPct: Math.min(
      100 - (offset / TOTAL_MINUTES) * 100,
      (span / TOTAL_MINUTES) * 100,
    ),
  };
}

function getInitials(emp: Employee): string {
  return `${emp.firstName.charAt(0)}${emp.lastName.charAt(0)}`.toUpperCase();
}

function getAvatarTone(department: Department): string {
  return department === "CUISINE"
    ? "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30"
    : "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/30";
}

export const DayTimelineView = memo(function DayTimelineView({
  dateInfo,
  dayShifts,
  rolesMap,
  salleEmployees,
  cuisineEmployees,
  activeServices,
  planningMode,
  onPlanningModeChange,
  isLocked,
  isWeekPublished,
  onToggleLockDate,
  onCellClick,
  onOpenEmployeeDetail,
}: DayTimelineViewProps) {
  const shiftsByEmp = useMemo(() => {
    const map = new Map<string, Shift[]>();
    for (const s of dayShifts) {
      const list = map.get(s.employeeId);
      if (list) list.push(s);
      else map.set(s.employeeId, [s]);
    }
    return map;
  }, [dayShifts]);

  const hourlyHeadcount = useMemo(() => {
    return HOURS_AXIS.map((h) => {
      const slotStart = h * 60;
      const slotEnd = (h + 1) * 60;
      const present = new Set<string>();
      for (const s of dayShifts) {
        if (s.status !== "WORKED") continue;
        let st = parseTimeToMinutes(s.startTime);
        let en = parseTimeToMinutes(s.endTime);
        if (en <= st) en += 24 * 60;
        if (st < START_HOUR * 60 && en <= 6 * 60) {
          st += 24 * 60;
          en += 24 * 60;
        }
        if (st < slotEnd && en > slotStart) {
          present.add(s.employeeId);
        }
      }
      return present.size;
    });
  }, [dayShifts]);

  const totalDayHours = useMemo(
    () =>
      dayShifts.reduce(
        (acc, s) =>
          s.status === "WORKED"
            ? acc + calculateDurationHours(s.startTime, s.endTime)
            : acc,
        0,
      ),
    [dayShifts],
  );

  const renderSection = (
    title: string,
    department: Department,
    employees: Employee[],
  ) => {
    if (employees.length === 0) return null;
    return (
      <Fragment key={department}>
        <div className="grid grid-cols-[200px_1fr_92px] bg-[var(--rp-bg-subtle)] border-b border-[var(--rp-border)]">
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--rp-text-muted)] flex items-center gap-1.5 sticky left-0 bg-[var(--rp-bg-subtle)] z-10 border-r border-[var(--rp-border)]">
            {department === "SALLE" ? (
              <Wine className="w-3 h-3 text-sky-500" />
            ) : (
              <Utensils className="w-3 h-3 text-amber-500" />
            )}
            {title} · {employees.length}
          </div>
          <div />
          <div className="border-l border-[var(--rp-border)]" />
        </div>

        {employees.map((emp) => {
          const empShifts = shiftsByEmp.get(emp.id) ?? [];
          const workedHours = empShifts.reduce(
            (acc, s) =>
              s.status === "WORKED"
                ? acc + calculateDurationHours(s.startTime, s.endTime)
                : acc,
            0,
          );

          const defaultService: ServiceType =
            activeServices.includes("MIDI") &&
            !empShifts.some((s) => s.service === "MIDI")
              ? "MIDI"
              : activeServices.includes("SOIR")
                ? "SOIR"
                : (activeServices[0] ?? "MIDI");

          return (
            <div
              key={emp.id}
              className="grid grid-cols-[200px_1fr_92px] border-b border-[var(--rp-border)] bg-[var(--rp-bg-surface)] hover:bg-[var(--rp-bg-hover)]/25 transition-colors min-h-[56px]"
            >
              {/* Employee column */}
              <button
                type="button"
                onClick={() => onOpenEmployeeDetail(emp.id)}
                className="sticky left-0 z-10 bg-[var(--rp-bg-surface)] border-r border-[var(--rp-border)] px-3 py-2 flex items-center gap-2.5 text-left hover:bg-[var(--rp-bg-hover)] transition-colors"
              >
                <div
                  className={`w-8 h-8 rounded-full border text-[11px] font-bold flex items-center justify-center shrink-0 ${getAvatarTone(department)}`}
                >
                  {getInitials(emp)}
                </div>
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold text-[var(--rp-text-primary)] truncate">
                    {emp.firstName} {emp.lastName}
                  </div>
                  <div className="text-[10px] text-[var(--rp-text-muted)]">
                    {emp.status === "EXTRA"
                      ? "Extra"
                      : emp.weeklyContractHours !== null
                        ? `${emp.weeklyContractHours}h/sem`
                        : "Contrat"}
                  </div>
                </div>
              </button>

              {/* Timeline track */}
              <div
                className={`relative min-h-[56px] ${
                  isLocked ? "cursor-not-allowed opacity-85" : "cursor-pointer"
                }`}
              >
                {!isLocked && (
                  <button
                    type="button"
                    aria-label={`Ajouter un shift pour ${emp.firstName} ${emp.lastName} le ${dateInfo.label}`}
                    onClick={() =>
                      onCellClick(emp.id, dateInfo.iso, defaultService, null)
                    }
                    className="absolute inset-0 w-full h-full bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                  />
                )}
                {/* Vertical hour grid lines */}
                <div className="absolute inset-0 grid grid-cols-18 pointer-events-none">
                  {HOURS_AXIS.map((h) => (
                    <div
                      key={h}
                      className="border-r border-[var(--rp-border)]/60 last:border-r-0"
                    />
                  ))}
                </div>

                {/* Shift bars */}
                {empShifts
                  .filter((s) => s.status === "WORKED")
                  .map((shift) => {
                    const role = rolesMap[shift.roleId];
                    const color = role?.color ?? "#64748B";
                    const { leftPct, widthPct } = getShiftBarGeometry(
                      shift.startTime,
                      shift.endTime,
                    );
                    const duration = calculateDurationHours(
                      shift.startTime,
                      shift.endTime,
                    );

                    return (
                      <button
                        key={shift.id}
                        type="button"
                        disabled={isLocked}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!isLocked) {
                            onCellClick(
                              emp.id,
                              dateInfo.iso,
                              shift.service,
                              shift,
                            );
                          }
                        }}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: `${color}26`,
                          boxShadow: `inset 3.5px 0 0 ${color}`,
                          borderColor: `${color}66`,
                        }}
                        className="absolute top-2 bottom-2 rounded-md border px-2 py-1 text-left overflow-hidden flex flex-col justify-center hover:brightness-97 transition-all"
                        title={`${shift.startTime} - ${shift.endTime} · ${role?.name ?? "Poste"}`}
                      >
                        <div className="flex items-center gap-1 text-[11px] font-bold text-[var(--rp-text-primary)] truncate tabular-nums">
                          {shift.service === "MIDI" ? (
                            <Sun className="w-3 h-3 text-amber-500 shrink-0" />
                          ) : (
                            <Moon className="w-3 h-3 text-indigo-500 shrink-0" />
                          )}
                          <span className="truncate">
                            {shift.startTime} - {shift.endTime}
                          </span>
                          <span className="text-[10px] font-medium text-[var(--rp-text-secondary)] ml-auto shrink-0">
                            {formatHours(duration)}
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--rp-text-secondary)] truncate">
                          {role?.name ?? "Poste"}
                        </div>
                      </button>
                    );
                  })}

                {empShifts.length === 0 && !isLocked && (
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity pointer-events-none">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-600 text-[10px] font-medium dark:bg-blue-500/15 dark:border-blue-500/40 dark:text-blue-300">
                      <Plus className="w-3 h-3" /> Ajouter un shift
                    </span>
                  </div>
                )}
              </div>

              {/* Right total */}
              <div className="sticky right-0 z-10 bg-[var(--rp-bg-surface)] border-l border-[var(--rp-border)] px-3 py-2 flex items-center justify-end text-[12px] font-bold text-[var(--rp-text-primary)] tabular-nums">
                {formatHoursHHMM(workedHours)}
              </div>
            </div>
          );
        })}
      </Fragment>
    );
  };

  return (
    <div className="bg-[var(--rp-bg-surface)] border border-[var(--rp-border)] rounded-xl overflow-hidden shadow-xs print-clean">
      <div className="overflow-auto max-h-[calc(100vh-120px)]">
        <div className="min-w-[1160px]">
          {/* Timeline header */}
          <div className="sticky top-0 z-20 grid grid-cols-[200px_1fr_92px] bg-[var(--rp-bg-surface)] border-b border-[var(--rp-border)]">
            <div className="sticky left-0 z-30 bg-[var(--rp-bg-surface)] border-r border-[var(--rp-border)] px-3 py-2 flex items-center justify-between">
              <div className="flex items-center gap-3 text-[12px]">
                <button
                  type="button"
                  onClick={() => onPlanningModeChange("EMPLOYEE")}
                  className={`font-semibold pb-1 border-b-2 ${
                    planningMode === "EMPLOYEE"
                      ? "text-[var(--rp-text-primary)] border-blue-600"
                      : "text-[var(--rp-text-muted)] border-transparent"
                  }`}
                >
                  Employés
                </button>
                <button
                  type="button"
                  onClick={() => onPlanningModeChange("ROLE")}
                  className={`font-semibold pb-1 border-b-2 ${
                    planningMode === "ROLE"
                      ? "text-[var(--rp-text-primary)] border-blue-600"
                      : "text-[var(--rp-text-muted)] border-transparent"
                  }`}
                >
                  Postes
                </button>
              </div>
              <button
                type="button"
                disabled={isWeekPublished}
                onClick={() => onToggleLockDate(dateInfo.iso)}
                title={
                  isWeekPublished
                    ? "Semaine publiée"
                    : isLocked
                      ? "Déverrouiller cette journée"
                      : "Verrouiller cette journée"
                }
                aria-label={
                  isLocked
                    ? "Déverrouiller la journée"
                    : "Verrouiller la journée"
                }
                className={`p-1 rounded transition-colors ${
                  isLocked
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-[var(--rp-text-muted)] hover:text-[var(--rp-text-primary)]"
                }`}
              >
                {isLocked ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <LockOpen className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-18 items-center">
              {HOURS_AXIS.map((h) => (
                <div
                  key={h}
                  className="text-center text-[10px] font-semibold text-[var(--rp-text-muted)] py-2 border-r border-[var(--rp-border)]/60 last:border-r-0 tabular-nums"
                >
                  {formatAxisHour(h)}
                </div>
              ))}
            </div>

            <div className="sticky right-0 z-30 bg-[var(--rp-bg-surface)] border-l border-[var(--rp-border)] px-3 py-2 flex items-center justify-end text-[12px] font-semibold text-[var(--rp-text-primary)]">
              Total
            </div>
          </div>

          {renderSection("Salle", "SALLE", salleEmployees)}
          {renderSection("Cuisine", "CUISINE", cuisineEmployees)}

          {/* Footer: hourly headcount */}
          <div className="sticky bottom-0 z-20 grid grid-cols-[200px_1fr_92px] bg-[var(--rp-bg-surface)] border-t border-[var(--rp-border)]">
            <div className="sticky left-0 z-30 bg-[var(--rp-bg-surface)] border-r border-[var(--rp-border)] px-3 py-2 text-[11px] font-semibold text-[var(--rp-text-primary)]">
              Effectif / heure
            </div>
            <div className="grid grid-cols-18 items-center">
              {hourlyHeadcount.map((count, idx) => (
                <div
                  key={HOURS_AXIS[idx]}
                  className={`text-center text-[10px] py-2 border-r border-[var(--rp-border)]/60 last:border-r-0 tabular-nums ${
                    count > 0
                      ? "font-bold text-blue-600 dark:text-blue-400"
                      : "text-[var(--rp-text-muted)]/50"
                  }`}
                >
                  {count > 0 ? count : "·"}
                </div>
              ))}
            </div>
            <div className="sticky right-0 z-30 bg-[var(--rp-bg-surface)] border-l border-[var(--rp-border)] px-3 py-2 flex items-center justify-end text-[12px] font-bold text-[var(--rp-text-primary)] tabular-nums">
              {formatHours(totalDayHours)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
