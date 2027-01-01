import {
  AlertCircle,
  Ban,
  Coffee,
  HeartPulse,
  Lock,
  LockOpen,
  Pin,
  PinOff,
  Plus,
  Umbrella,
} from "lucide-react";
import { ServiceIcon } from "./ServiceIcon";
import { Fragment, memo, useMemo } from "react";
import { STATUS_META } from "../data/defaults";
import {
  ABSENCE_TYPE_META,
  getEmployeeSlotBlockReason,
  type SlotBlockReason,
} from "../domain/absences";
import type { HalfDayConfigGetter } from "../domain/analytics";
import { FALLBACK_ROLE_COLOR, getRoleCardTintStyle } from "../styles/palette";
import { formatDepartmentLabel } from "../utils/labels";
import type {
  Absence,
  DateInfo,
  Department,
  Employee,
  OperationMode,
  PlanningMode,
  RolesMap,
  ScheduleAnalytics,
  ServiceType,
  Shift,
} from "../types";
import {
  calculateDurationHours,
  formatHours,
  formatHoursHHMM,
  formatServiceLabel,
  parseTimeToMinutes,
} from "../utils/time";
import { DepartmentSectionLabel } from "./planning/DepartmentSectionLabel";
import { EmployeeIdentityButton } from "./planning/EmployeeIdentityButton";
import {
  resolveDefaultService,
  sortCellShifts,
} from "./planning/employeeGridHelpers";
import { PlanningModeToggle } from "./planning/PlanningModeToggle";

interface DayTimelineViewProps {
  dateInfo: DateInfo;
  dayShifts: Shift[];
  absences: Absence[];
  rolesMap: RolesMap;
  salleEmployees: Employee[];
  cuisineEmployees: Employee[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  operationMode?: OperationMode;
  analytics: ScheduleAnalytics;
  planningMode: PlanningMode;
  onPlanningModeChange: (mode: PlanningMode) => void;
  isLocked: boolean;
  isWeekPublished: boolean;
  onToggleLockDate: (dateIso: string) => void;
  onToggleShiftLock?: (shiftId: string) => void;
  onQuickAssignSlot: (
    roleId: string,
    dateIso: string,
    service: ServiceType,
  ) => void;
  onCellClick: (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
    existingShift: Shift | null,
  ) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

const START_HOUR = 8; // 08:00
const END_HOUR = 28; // 04:00 next day
const TOTAL_HOURS = END_HOUR - START_HOUR;
const TOTAL_MINUTES = TOTAL_HOURS * 60;
export const HOURS_AXIS = Array.from(
  { length: TOTAL_HOURS },
  (_, i) => START_HOUR + i,
);

export function formatAxisHour(hour: number): string {
  const h = hour >= 24 ? hour - 24 : hour;
  return `${String(h).padStart(2, "0")}h`;
}

export function getShiftBarGeometry(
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

function renderBlockPillContent(block: SlotBlockReason) {
  const pillBorderClass =
    block.kind === "FIXED_REST"
      ? "border-border-strong"
      : block.absence?.type === "MALADIE"
        ? "border-danger-border"
        : "";
  const pillBorderStyle =
    block.kind !== "FIXED_REST" && block.absence?.type === "CONGE_PAYE"
      ? { borderColor: "var(--rp-cp-border)" }
      : block.kind !== "FIXED_REST" && block.absence?.type === "REPOS_EXC"
        ? { borderColor: "var(--rp-re-border)" }
        : undefined;

  return (
    <span
      className={`inline-flex items-center gap-1.5 min-w-0 max-w-full px-2 py-0.5 rounded-full bg-surface/95 border shadow-sm ${pillBorderClass}`}
      style={pillBorderStyle}
    >
      {block.kind === "FIXED_REST" ? (
        <Coffee className="w-3.5 h-3.5 shrink-0" />
      ) : block.absence?.type === "CONGE_PAYE" ? (
        <Umbrella className="w-3.5 h-3.5 shrink-0" />
      ) : block.absence?.type === "MALADIE" ? (
        <HeartPulse className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <Ban className="w-3.5 h-3.5 shrink-0" />
      )}
      <span className="truncate">{block.label}</span>
    </span>
  );
}

function renderStatusIcon(status: Shift["status"], className: string) {
  if (status === "CP") return <Umbrella className={className} />;
  if (status === "AM") return <HeartPulse className={className} />;
  return <Coffee className={className} />;
}

function renderShiftPinButton({
  shift,
  isLocked,
  onToggleShiftLock,
}: {
  shift: Shift;
  isLocked: boolean;
  onToggleShiftLock?: (shiftId: string) => void;
}) {
  const isPinned = shift.isLocked === true;
  if (onToggleShiftLock && !isLocked) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleShiftLock(shift.id);
        }}
        aria-label={
          isPinned
            ? "Désépingler ce créneau"
            : "Épingler ce créneau (protéger de l'auto-planning)"
        }
        title={
          isPinned
            ? "Épinglé (protégé de l'auto-planning) — Cliquer pour désépingler"
            : "Épingler pour protéger de l'auto-planning"
        }
        className={`no-print absolute -top-1.5 -right-1.5 z-10 p-0.5 rounded-full border shadow-sm transition-opacity ${
          isPinned
            ? "opacity-100 bg-warning-soft border-warning-border text-warning-fg"
            : "opacity-0 group-hover/card:opacity-100 bg-surface border-border text-fg-muted hover:text-warning-fg"
        }`}
      >
        {isPinned ? (
          <PinOff className="w-2.5 h-2.5" />
        ) : (
          <Pin className="w-2.5 h-2.5" />
        )}
      </button>
    );
  }
  if (isPinned) {
    return (
      <span
        aria-label="Créneau épinglé"
        className="absolute -top-1.5 -right-1.5 z-10 p-0.5 rounded-full border bg-warning-soft border-warning-border text-warning-fg"
      >
        <Pin className="w-2.5 h-2.5" />
      </span>
    );
  }
  return null;
}

export const DayTimelineView = memo(function DayTimelineView({
  dateInfo,
  dayShifts,
  absences,
  rolesMap,
  salleEmployees,
  cuisineEmployees,
  activeServices,
  getHalfDayConfig,
  operationMode,
  analytics,
  planningMode,
  onPlanningModeChange,
  isLocked,
  isWeekPublished,
  onToggleLockDate,
  onToggleShiftLock,
  onQuickAssignSlot,
  onCellClick,
  onOpenEmployeeDetail,
}: DayTimelineViewProps) {
  const openServices = useMemo(
    () =>
      activeServices.filter(
        (svc) => getHalfDayConfig(dateInfo.dayOfWeek, svc).isOpen,
      ),
    [activeServices, getHalfDayConfig, dateInfo.dayOfWeek],
  );
  const isDayOpen = openServices.length > 0;

  const conflictKeys = useMemo(() => {
    const set = new Set<string>();
    for (const alert of analytics.alerts) {
      if (alert.employeeId && alert.date && alert.service) {
        set.add(`${alert.employeeId}_${alert.date}_${alert.service}`);
      }
    }
    return set;
  }, [analytics.alerts]);

  const dayVacantSlots = useMemo(
    () => analytics.understaffedSlots.filter((s) => s.dateIso === dateInfo.iso),
    [analytics.understaffedSlots, dateInfo.iso],
  );

  const totalVacantCount = useMemo(
    () => dayVacantSlots.reduce((acc, s) => acc + s.missing, 0),
    [dayVacantSlots],
  );

  const vacantSlotsByService = useMemo(() => {
    const map = new Map<ServiceType, typeof dayVacantSlots>();
    for (const slot of dayVacantSlots) {
      const list = map.get(slot.service);
      if (list) list.push(slot);
      else map.set(slot.service, [slot]);
    }
    return map;
  }, [dayVacantSlots]);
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

  const presentEmployeesCount = useMemo(() => {
    const present = new Set<string>();
    for (const s of dayShifts) {
      if (s.status === "WORKED") present.add(s.employeeId);
    }
    return present.size;
  }, [dayShifts]);

  const renderSection = (
    title: string,
    department: Department,
    employees: Employee[],
  ) => {
    if (employees.length === 0) return null;
    return (
      <Fragment key={department}>
        <div className="grid grid-cols-[200px_1fr_92px] bg-subtle border-b border-border">
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-fg-muted flex items-center sticky left-0 bg-subtle z-10 border-r border-border">
            <DepartmentSectionLabel
              department={department}
              label={title}
              count={employees.length}
            />
          </div>
          <div />
          <div className="border-l border-border" />
        </div>

        {employees.map((emp) => {
          const empShifts = sortCellShifts(shiftsByEmp.get(emp.id) ?? []);
          const workedShifts = empShifts.filter((s) => s.status === "WORKED");
          const nonWorkedShifts = empShifts.filter(
            (s) => s.status !== "WORKED",
          );
          const workedHours = workedShifts.reduce(
            (acc, s) => acc + calculateDurationHours(s.startTime, s.endTime),
            0,
          );

          const defaultService: ServiceType = resolveDefaultService(
            openServices.length > 0 ? openServices : activeServices,
            empShifts,
          );

          const fullDayBlock =
            empShifts.length === 0 && isDayOpen
              ? getEmployeeSlotBlockReason(
                  absences,
                  emp.id,
                  dateInfo.iso,
                  dateInfo.dayOfWeek,
                  emp.fixedSchedule,
                  undefined,
                  openServices,
                  operationMode,
                )
              : null;

          // Per-service fixed rests when not covered by a full-day block or an explicit shift
          const partialFixedRests =
            !fullDayBlock && isDayOpen
              ? openServices
                  .filter((svc) => !empShifts.some((s) => s.service === svc))
                  .map((svc) => ({
                    service: svc,
                    block: getEmployeeSlotBlockReason(
                      absences,
                      emp.id,
                      dateInfo.iso,
                      dateInfo.dayOfWeek,
                      emp.fixedSchedule,
                      svc,
                      openServices,
                      operationMode,
                    ),
                  }))
                  .filter(
                    (
                      entry,
                    ): entry is {
                      service: ServiceType;
                      block: SlotBlockReason;
                    } => entry.block?.kind === "FIXED_REST",
                  )
              : [];

          // Collapse identical non-worked shifts across all open services into a single full-width bar
          const isFullDayNonWorked =
            workedShifts.length === 0 &&
            nonWorkedShifts.length > 0 &&
            partialFixedRests.length === 0 &&
            nonWorkedShifts.every(
              (s) => s.status === nonWorkedShifts[0].status,
            ) &&
            (openServices.length <= 1 ||
              nonWorkedShifts.length >= openServices.length);

          return (
            <div
              key={emp.id}
              className="grid grid-cols-[200px_1fr_92px] border-b border-border bg-surface hover:bg-hover/25 transition-colors min-h-[56px]"
            >
              {/* Employee column */}
              <EmployeeIdentityButton
                employee={emp}
                department={department}
                contractSuffix="/sem"
                onClick={() => onOpenEmployeeDetail(emp.id)}
                className="sticky left-0 z-10 bg-surface border-r border-border px-3 py-2 flex items-center gap-2.5 text-left hover:bg-hover transition-colors"
              />

              {/* Timeline track */}
              <div
                className={`relative min-h-[56px] ${
                  !isDayOpen
                    ? "bg-muted/40"
                    : isLocked
                      ? "cursor-not-allowed opacity-85"
                      : "cursor-pointer"
                }`}
              >
                {!isLocked && isDayOpen && (
                  <button
                    type="button"
                    aria-label={`Ajouter un shift pour ${emp.firstName} ${emp.lastName} le ${dateInfo.label}`}
                    onClick={() =>
                      onCellClick(emp.id, dateInfo.iso, defaultService, null)
                    }
                    className="absolute inset-0 w-full h-full bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                  />
                )}
                {/* Vertical hour grid lines */}
                <div className="absolute inset-0 grid grid-cols-20 pointer-events-none">
                  {HOURS_AXIS.map((h) => (
                    <div
                      key={h}
                      className="border-r border-border/60 last:border-r-0"
                    />
                  ))}
                </div>

                {/* Closed day */}
                {empShifts.length === 0 && !isDayOpen && (
                  <div className="absolute inset-0 flex items-center justify-center text-[11px] text-fg-muted opacity-65 select-none pointer-events-none">
                    Fermé
                  </div>
                )}

                {/* Full-day absence or fixed rest (no explicit shifts) */}
                {fullDayBlock && (
                  <div
                    title={fullDayBlock.detail}
                    className={`absolute inset-x-1.5 top-2 bottom-2 rounded-md border border-l-[3.5px] px-2 flex items-center justify-center text-[11px] font-semibold select-none pointer-events-none ${
                      fullDayBlock.kind === "FIXED_REST"
                        ? "rp-rest-hatch rp-status-rest text-fg"
                        : fullDayBlock.absence
                          ? ABSENCE_TYPE_META[fullDayBlock.absence.type].cellBg
                          : ABSENCE_TYPE_META.CONGE_PAYE.cellBg
                    }`}
                  >
                    {renderBlockPillContent(fullDayBlock)}
                  </div>
                )}

                {/* Per-service fixed rest bands */}
                {partialFixedRests.map(({ service, block }) => {
                  const cfg = getHalfDayConfig(dateInfo.dayOfWeek, service);
                  const { leftPct, widthPct } = getShiftBarGeometry(
                    cfg.startTime,
                    cfg.endTime,
                  );
                  return (
                    <div
                      key={`fixed-rest-${service}`}
                      title={block.detail}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className="absolute top-2 bottom-2 rounded-md border border-l-[3.5px] rp-rest-hatch rp-status-rest text-fg px-2 flex items-center justify-center text-[11px] font-semibold select-none pointer-events-none overflow-hidden"
                    >
                      {renderBlockPillContent(block)}
                    </div>
                  );
                })}

                {/* Non-worked shifts (REST, CP, AM) */}
                {isFullDayNonWorked
                  ? (() => {
                      const primaryShift = nonWorkedShifts[0];
                      const meta = STATUS_META[primaryShift.status];
                      const isPinned = primaryShift.isLocked === true;
                      return (
                        <div
                          key={primaryShift.id}
                          className="group/card absolute inset-x-1.5 top-2 bottom-2"
                        >
                          {renderShiftPinButton({
                            shift: primaryShift,
                            isLocked,
                            onToggleShiftLock,
                          })}
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isLocked) {
                                onCellClick(
                                  emp.id,
                                  dateInfo.iso,
                                  primaryShift.service,
                                  primaryShift,
                                );
                              }
                            }}
                            title={
                              isLocked
                                ? `${meta.label} — Journée verrouillée`
                                : isPinned
                                  ? `${meta.label} — Épinglé (protégé de l'auto-planning)`
                                  : `${meta.label} — Cliquer pour éditer`
                            }
                            className={`w-full h-full rounded-md border-l-[3.5px] px-2 flex items-center justify-center gap-2 text-[11px] font-semibold hover:brightness-97 transition-all overflow-hidden ${meta.badge} ${
                              isPinned ? "ring-1 ring-warning" : ""
                            } ${isLocked ? "cursor-not-allowed" : "cursor-pointer"}`}
                          >
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface/95 border border-current/25 shadow-sm min-w-0">
                              {renderStatusIcon(
                                primaryShift.status,
                                "w-3.5 h-3.5 shrink-0",
                              )}
                              <span className="truncate">{meta.label}</span>
                            </span>
                          </button>
                        </div>
                      );
                    })()
                  : nonWorkedShifts.map((shift) => {
                      const meta = STATUS_META[shift.status];
                      const isPinned = shift.isLocked === true;
                      const cfg = getHalfDayConfig(
                        dateInfo.dayOfWeek,
                        shift.service,
                      );
                      const { leftPct, widthPct } = getShiftBarGeometry(
                        cfg.startTime,
                        cfg.endTime,
                      );
                      return (
                        <div
                          key={shift.id}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className="group/card absolute top-2 bottom-2"
                        >
                          {renderShiftPinButton({
                            shift,
                            isLocked,
                            onToggleShiftLock,
                          })}
                          <button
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
                            title={
                              isLocked
                                ? `${meta.label} (${formatServiceLabel(shift.service, operationMode)}) — Journée verrouillée`
                                : isPinned
                                  ? `${meta.label} (${formatServiceLabel(shift.service, operationMode)}) — Épinglé (protégé de l'auto-planning)`
                                  : `${meta.label} (${formatServiceLabel(shift.service, operationMode)}) — Cliquer pour éditer`
                            }
                            className={`w-full h-full rounded-md border-l-[3.5px] px-2 flex items-center justify-center gap-1.5 text-[11px] font-semibold hover:brightness-97 transition-all overflow-hidden ${meta.badge} ${
                              isPinned ? "ring-1 ring-warning" : ""
                            } ${isLocked ? "cursor-not-allowed" : "cursor-pointer"}`}
                          >
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface/95 border border-current/25 shadow-sm min-w-0 max-w-full">
                              {renderStatusIcon(
                                shift.status,
                                "w-3 h-3 shrink-0",
                              )}
                              <span className="truncate">{meta.label}</span>
                              <span className="px-1 py-0.5 rounded bg-chip-scrim text-[9px] font-bold leading-none shrink-0">
                                {shift.service === "MIDI" ? "M" : "S"}
                              </span>
                            </span>
                          </button>
                        </div>
                      );
                    })}

                {/* Worked shift bars */}
                {workedShifts.map((shift) => {
                  const role = rolesMap[shift.roleId];
                  const color = role?.color ?? FALLBACK_ROLE_COLOR;
                  const { leftPct, widthPct } = getShiftBarGeometry(
                    shift.startTime,
                    shift.endTime,
                  );
                  const duration = calculateDurationHours(
                    shift.startTime,
                    shift.endTime,
                  );
                  const hasConflict = conflictKeys.has(
                    `${emp.id}_${dateInfo.iso}_${shift.service}`,
                  );
                  const isPinned = shift.isLocked === true;

                  return (
                    <div
                      key={shift.id}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className="group/card absolute top-2 bottom-2"
                    >
                      {renderShiftPinButton({
                        shift,
                        isLocked,
                        onToggleShiftLock,
                      })}
                      <button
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
                        style={getRoleCardTintStyle(color, {
                          hasConflict,
                          bgAlpha: "26",
                          borderAlpha: "66",
                        })}
                        className={`w-full h-full rounded-md border px-2 py-1 text-left overflow-hidden flex flex-col justify-center hover:brightness-97 transition-all ${
                          isPinned ? "ring-1 ring-warning" : ""
                        } ${isLocked ? "cursor-not-allowed" : "cursor-pointer"}`}
                        title={
                          isLocked
                            ? `${shift.startTime} - ${shift.endTime} · ${role?.name ?? "Poste"} — Journée verrouillée`
                            : isPinned
                              ? `${shift.startTime} - ${shift.endTime} · ${role?.name ?? "Poste"} — Épinglé (protégé de l'auto-planning)`
                              : `${shift.startTime} - ${shift.endTime} · ${role?.name ?? "Poste"} (${formatServiceLabel(shift.service, operationMode)}) — Cliquer pour éditer`
                        }
                      >
                        <div className="flex items-center gap-1 text-[11px] font-bold text-fg truncate tabular-nums">
                          <ServiceIcon service={shift.service} size="sm" />
                          <span className="truncate">
                            {shift.startTime} - {shift.endTime}
                          </span>
                          <span className="text-[10px] font-medium text-fg-secondary ml-auto shrink-0">
                            {formatHours(duration)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[10px] text-fg-secondary">
                          <span className="truncate flex items-center gap-1">
                            <span className="truncate">
                              {role?.name ?? "Poste"}
                            </span>
                            {shift.isAutoFilledExtra && (
                              <span className="text-[9px] font-bold px-1 rounded bg-warning-soft text-warning-fg shrink-0">
                                E
                              </span>
                            )}
                          </span>
                          {hasConflict && (
                            <AlertCircle
                              aria-label="Conflit détecté"
                              className="w-3.5 h-3.5 text-danger shrink-0"
                            />
                          )}
                        </div>
                      </button>
                    </div>
                  );
                })}

                {empShifts.length === 0 &&
                  !fullDayBlock &&
                  partialFixedRests.length === 0 &&
                  isDayOpen &&
                  !isLocked && (
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity pointer-events-none">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full rp-badge-accent text-[10px] font-medium">
                        <Plus className="w-3 h-3" /> Ajouter un shift
                      </span>
                    </div>
                  )}
              </div>

              {/* Right total */}
              <div className="sticky right-0 z-10 bg-surface border-l border-border px-3 py-2 flex items-center justify-end text-[12px] font-bold text-fg tabular-nums">
                {formatHoursHHMM(workedHours)}
              </div>
            </div>
          );
        })}
      </Fragment>
    );
  };

  return (
    <div className="rp-grid-frame print-clean">
      <div className="overflow-auto max-h-[calc(100vh-120px)]">
        <div className="min-w-[1160px]">
          {/* Timeline header */}
          <div className="sticky top-0 z-20 grid grid-cols-[200px_1fr_92px] bg-surface border-b border-border">
            <div className="sticky left-0 z-30 bg-surface border-r border-border px-3 py-2 flex items-center justify-between">
              <PlanningModeToggle
                planningMode={planningMode}
                onPlanningModeChange={onPlanningModeChange}
              />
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
                  isLocked ? "text-warning-fg" : "text-fg-muted hover:text-fg"
                }`}
              >
                {isLocked ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <LockOpen className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-20 items-center">
              {HOURS_AXIS.map((h) => (
                <div
                  key={h}
                  className="text-center text-[10px] font-semibold text-fg-muted py-2 border-r border-border/60 last:border-r-0 tabular-nums"
                >
                  {formatAxisHour(h)}
                </div>
              ))}
            </div>

            <div className="sticky right-0 z-30 bg-surface border-l border-border px-3 py-2 flex items-center justify-end text-[12px] font-semibold text-fg">
              Total
            </div>
          </div>

          {/* Unassigned / vacant slots row (synced with Week view) */}
          {dayVacantSlots.length > 0 && (
            <div className="grid grid-cols-[200px_1fr_92px] border-b border-border bg-subtle/50 min-h-[56px]">
              <div className="sticky left-0 z-10 bg-surface border-r border-border px-3 py-2 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full rp-badge-accent text-[10px] font-bold flex items-center justify-center shrink-0">
                  N/A
                </div>
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold text-fg truncate">
                    Non assignés
                  </div>
                  <div className="text-[10px] text-fg-muted tabular-nums truncate">
                    {totalVacantCount} poste(s) vacant(s)
                  </div>
                </div>
              </div>

              <div className="relative min-h-[56px]">
                <div className="absolute inset-0 grid grid-cols-20 pointer-events-none">
                  {HOURS_AXIS.map((h) => (
                    <div
                      key={h}
                      className="border-r border-border/60 last:border-r-0"
                    />
                  ))}
                </div>
                {Array.from(vacantSlotsByService.entries()).map(
                  ([service, slots]) => {
                    const cfg = getHalfDayConfig(dateInfo.dayOfWeek, service);
                    const firstExpected = slots[0]?.expectedShifts?.[0];
                    const start = firstExpected?.startTime ?? cfg.startTime;
                    const end = firstExpected?.endTime ?? cfg.endTime;
                    const { leftPct, widthPct } = getShiftBarGeometry(
                      start,
                      end,
                    );
                    return (
                      <div
                        key={service}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className="absolute top-1.5 bottom-1.5 flex items-center gap-1 overflow-x-auto px-1"
                      >
                        {slots.map((slot) => {
                          const role = rolesMap[slot.roleId];
                          const color = role?.color ?? FALLBACK_ROLE_COLOR;
                          const slotHint = slot.expectedShifts?.[0];
                          const timeHint = slotHint
                            ? `${slotHint.startTime}–${slotHint.endTime}`
                            : null;
                          return (
                            <button
                              key={`${slot.dateIso}_${slot.service}_${slot.roleId}`}
                              type="button"
                              disabled={isLocked}
                              onClick={() => {
                                if (!isLocked) {
                                  onQuickAssignSlot(
                                    slot.roleId,
                                    slot.dateIso,
                                    slot.service,
                                  );
                                }
                              }}
                              style={{
                                borderColor: `${color}88`,
                                backgroundColor: `${color}18`,
                              }}
                              title={
                                isLocked
                                  ? "Journée verrouillée"
                                  : `${slot.missing} ${role?.name ?? "poste"}(s) vacant(s) (${formatServiceLabel(slot.service, operationMode)}${timeHint ? ` ${timeHint}` : ""}) — Cliquer pour assigner`
                              }
                              className={`shrink-0 rounded-md border border-dashed px-2 py-1 text-[10px] font-medium flex items-center gap-1.5 select-none transition-colors ${
                                isLocked
                                  ? "cursor-not-allowed opacity-60"
                                  : "cursor-pointer hover:bg-hover"
                              }`}
                            >
                              <ServiceIcon service={slot.service} size="xs" />
                              <span className="truncate text-fg max-w-[110px]">
                                {role?.name ?? "Poste"}
                              </span>
                              <span className="font-bold text-danger-fg tabular-nums shrink-0">
                                -{slot.missing}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  },
                )}
              </div>

              <div className="sticky right-0 z-10 bg-surface border-l border-border px-3 py-2 flex items-center justify-end text-[12px] font-semibold text-fg-muted tabular-nums">
                {formatHoursHHMM(
                  Math.max(
                    0,
                    analytics.totalNeededHours - analytics.totalPlannedHours,
                  ),
                )}
              </div>
            </div>
          )}

          {renderSection(
            formatDepartmentLabel("SALLE"),
            "SALLE",
            salleEmployees,
          )}
          {renderSection(
            formatDepartmentLabel("CUISINE"),
            "CUISINE",
            cuisineEmployees,
          )}

          {/* Footer: hourly headcount + daily summary */}
          <div className="sticky bottom-0 z-20 grid grid-cols-[200px_1fr_92px] bg-surface border-t border-border">
            <div className="sticky left-0 z-30 bg-surface border-r border-border px-3 py-2 flex flex-col justify-center">
              <div className="text-[11px] font-semibold text-fg leading-tight">
                Effectif / heure
              </div>
              <div className="text-[10px] text-fg-muted tabular-nums leading-tight mt-0.5">
                {presentEmployeesCount} pers.
              </div>
            </div>
            <div className="grid grid-cols-20 items-center">
              {hourlyHeadcount.map((count, idx) => (
                <div
                  key={HOURS_AXIS[idx]}
                  className={`text-center text-[10px] py-2 border-r border-border/60 last:border-r-0 tabular-nums ${
                    count > 0 ? "font-bold text-accent" : "text-fg-muted/50"
                  }`}
                >
                  {count > 0 ? count : "·"}
                </div>
              ))}
            </div>
            <div className="sticky right-0 z-30 bg-surface border-l border-border px-3 py-2 flex items-center justify-end text-[12px] font-bold text-fg tabular-nums">
              {formatHours(totalDayHours)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
