import { AlertCircle, Lock, LockOpen, Pin, PinOff, Plus } from "lucide-react";
import { Fragment, memo, useMemo } from "react";
import type { HalfDayConfigGetter } from "../domain/analytics";
import { getRoleCardTintStyle } from "../styles/palette";
import type {
  DateInfo,
  Department,
  Employee,
  OperationMode,
  PlanningMode,
  Role,
  ScheduleAnalytics,
  ServiceType,
  Shift,
} from "../types";
import { formatDepartmentLabel } from "../utils/labels";
import {
  calculateDurationHours,
  formatHours,
  formatServiceLabel,
  parseTimeToMinutes,
} from "../utils/time";
import {
  formatAxisHour,
  getShiftBarGeometry,
  HOURS_AXIS,
} from "./DayTimelineView";
import { DepartmentSectionLabel } from "./planning/DepartmentSectionLabel";
import { PlanningModeToggle } from "./planning/PlanningModeToggle";
import { ServiceIcon } from "./ServiceIcon";

interface DayRoleTimelineViewProps {
  dateInfo: DateInfo;
  dayShifts: Shift[];
  employees: Employee[];
  salleRoles: Role[];
  cuisineRoles: Role[];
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
  onQuickAssign: (
    roleId: string,
    dateIso: string,
    service: ServiceType,
  ) => void;
  onEditShift: (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
    existingShift: Shift,
  ) => void;
}

const START_HOUR = 8;

function shiftMinuteBounds(
  startTime: string,
  endTime: string,
): { start: number; end: number } {
  let start = parseTimeToMinutes(startTime);
  let end = parseTimeToMinutes(endTime);
  if (end <= start) end += 24 * 60;
  if (start < START_HOUR * 60 && end <= 6 * 60) {
    start += 24 * 60;
    end += 24 * 60;
  }
  return { start, end };
}

interface MissingSlotBar {
  service: ServiceType;
  missing: number;
  startTime: string;
  endTime: string;
}

type LaneItem =
  | { kind: "shift"; shift: Shift; start: number; end: number }
  | { kind: "missing"; slot: MissingSlotBar; start: number; end: number };

/**
 * Greedily packs shift and missing-slot bars into non-overlapping horizontal lanes
 * so multiple employees on the same role never stack on top of each other.
 */
function packIntoLanes(items: LaneItem[]): LaneItem[][] {
  const sorted = [...items].sort((a, b) => a.start - b.start || a.end - b.end);
  const lanes: LaneItem[][] = [];
  const laneEnds: number[] = [];

  for (const item of sorted) {
    let placed = false;
    for (let i = 0; i < lanes.length; i++) {
      if (item.start >= laneEnds[i]) {
        lanes[i].push(item);
        laneEnds[i] = item.end;
        placed = true;
        break;
      }
    }
    if (!placed) {
      lanes.push([item]);
      laneEnds.push(item.end);
    }
  }
  return lanes;
}

export const DayRoleTimelineView = memo(function DayRoleTimelineView({
  dateInfo,
  dayShifts,
  employees,
  salleRoles,
  cuisineRoles,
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
  onQuickAssign,
  onEditShift,
}: DayRoleTimelineViewProps) {
  const employeeMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees],
  );

  const openServices = useMemo(
    () =>
      activeServices.filter(
        (svc) => getHalfDayConfig(dateInfo.dayOfWeek, svc).isOpen,
      ),
    [activeServices, getHalfDayConfig, dateInfo.dayOfWeek],
  );

  const conflictKeys = useMemo(() => {
    const set = new Set<string>();
    for (const alert of analytics.alerts) {
      if (alert.employeeId && alert.date && alert.service) {
        set.add(`${alert.employeeId}_${alert.date}_${alert.service}`);
      }
    }
    return set;
  }, [analytics.alerts]);

  const roleTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const s of dayShifts) {
      if (s.status !== "WORKED") continue;
      totals.set(
        s.roleId,
        (totals.get(s.roleId) ?? 0) +
          calculateDurationHours(s.startTime, s.endTime),
      );
    }
    return totals;
  }, [dayShifts]);

  const hourlyHeadcount = useMemo(() => {
    return HOURS_AXIS.map((h) => {
      const slotStart = h * 60;
      const slotEnd = (h + 1) * 60;
      const present = new Set<string>();
      for (const s of dayShifts) {
        if (s.status !== "WORKED") continue;
        const { start, end } = shiftMinuteBounds(s.startTime, s.endTime);
        if (start < slotEnd && end > slotStart) {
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
    roles: Role[],
  ) => {
    if (roles.length === 0) return null;
    return (
      <Fragment key={department}>
        <div className="grid grid-cols-[200px_1fr_92px] bg-subtle border-b border-border">
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-fg-muted flex items-center sticky left-0 bg-subtle z-10 border-r border-border">
            <DepartmentSectionLabel
              department={department}
              label={title}
              count={roles.length}
              unit="postes"
            />
          </div>
          <div />
          <div className="border-l border-border" />
        </div>

        {roles.map((role) => {
          const totalHours = roleTotals.get(role.id) ?? 0;
          const items: LaneItem[] = [];

          for (const service of openServices) {
            const cfg = getHalfDayConfig(dateInfo.dayOfWeek, service);
            const needed = cfg.requiredHeadcount[role.id] ?? 0;
            const assignedShifts = dayShifts.filter(
              (s) =>
                s.service === service &&
                s.roleId === role.id &&
                s.status === "WORKED",
            );

            for (const shift of assignedShifts) {
              const bounds = shiftMinuteBounds(shift.startTime, shift.endTime);
              items.push({ kind: "shift", shift, ...bounds });
            }

            const missing = Math.max(0, needed - assignedShifts.length);
            if (missing > 0) {
              const bounds = shiftMinuteBounds(cfg.startTime, cfg.endTime);
              items.push({
                kind: "missing",
                slot: {
                  service,
                  missing,
                  startTime: cfg.startTime,
                  endTime: cfg.endTime,
                },
                ...bounds,
              });
            }
          }

          const lanes = packIntoLanes(items);
          const laneCount = Math.max(1, lanes.length);
          const rowHeightPx = laneCount === 1 ? 56 : laneCount * 44 + 12;

          return (
            <div
              key={role.id}
              style={{ minHeight: `${rowHeightPx}px` }}
              className="grid grid-cols-[200px_1fr_92px] border-b border-border bg-surface hover:bg-hover/25 transition-colors"
            >
              {/* Role column */}
              <div className="sticky left-0 z-10 bg-surface border-r border-border px-3 py-2 flex items-center gap-2.5 text-left">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: role.color }}
                />
                <span className="text-[12px] font-semibold text-fg truncate">
                  {role.name}
                </span>
              </div>

              {/* Timeline track */}
              <div
                className={`relative ${
                  openServices.length === 0 ? "bg-muted/40" : ""
                }`}
                style={{ minHeight: `${rowHeightPx}px` }}
              >
                <div className="absolute inset-0 grid grid-cols-20 pointer-events-none">
                  {HOURS_AXIS.map((h) => (
                    <div
                      key={h}
                      className="border-r border-border/60 last:border-r-0"
                    />
                  ))}
                </div>

                {openServices.length === 0 && items.length === 0 && (
                  <div className="absolute inset-0 flex items-center justify-center text-[11px] text-fg-muted opacity-65 select-none pointer-events-none">
                    Fermé
                  </div>
                )}

                {lanes.map((lane, laneIdx) => {
                  const topPx = laneCount === 1 ? 8 : 6 + laneIdx * 44;
                  const heightPx = laneCount === 1 ? 40 : 38;
                  return lane.map((entry) => {
                    if (entry.kind === "missing") {
                      const { slot } = entry;
                      const { leftPct, widthPct } = getShiftBarGeometry(
                        slot.startTime,
                        slot.endTime,
                      );
                      return (
                        <button
                          key={`missing_${role.id}_${slot.service}`}
                          type="button"
                          disabled={isLocked}
                          onClick={() => {
                            if (!isLocked) {
                              onQuickAssign(
                                role.id,
                                dateInfo.iso,
                                slot.service,
                              );
                            }
                          }}
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            top: `${topPx}px`,
                            height: `${heightPx}px`,
                          }}
                          title={
                            isLocked
                              ? "Journée verrouillée"
                              : `${slot.missing} ${role.name} manquant(s) (${formatServiceLabel(slot.service, operationMode)}) — Cliquer pour assigner`
                          }
                          className="absolute rounded-md border border-dashed border-danger-border bg-danger-soft px-2 py-1 text-[10px] font-semibold text-danger-fg flex items-center justify-center gap-1 hover:bg-danger/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors overflow-hidden"
                        >
                          <Plus className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {slot.missing} manq. (
                            {slot.service === "MIDI" ? "M" : "S"})
                          </span>
                        </button>
                      );
                    }

                    const { shift } = entry;
                    const emp = employeeMap.get(shift.employeeId);
                    const empLabel = emp
                      ? `${emp.firstName} ${emp.lastName.charAt(0)}.`
                      : "?";
                    const { leftPct, widthPct } = getShiftBarGeometry(
                      shift.startTime,
                      shift.endTime,
                    );
                    const duration = calculateDurationHours(
                      shift.startTime,
                      shift.endTime,
                    );
                    const hasConflict = conflictKeys.has(
                      `${shift.employeeId}_${dateInfo.iso}_${shift.service}`,
                    );
                    const isPinned = shift.isLocked === true;

                    return (
                      <div
                        key={shift.id}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          top: `${topPx}px`,
                          height: `${heightPx}px`,
                        }}
                        className="group/card absolute"
                      >
                        {onToggleShiftLock && !isLocked && (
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
                        )}
                        {isPinned && (!onToggleShiftLock || isLocked) && (
                          <span
                            aria-label="Créneau épinglé"
                            className="absolute -top-1.5 -right-1.5 z-10 p-0.5 rounded-full border bg-warning-soft border-warning-border text-warning-fg"
                          >
                            <Pin className="w-2.5 h-2.5" />
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => {
                            if (!isLocked) {
                              onEditShift(
                                shift.employeeId,
                                dateInfo.iso,
                                shift.service,
                                shift,
                              );
                            }
                          }}
                          style={getRoleCardTintStyle(role.color, {
                            hasConflict,
                            bgAlpha: "26",
                            borderAlpha: "66",
                          })}
                          title={
                            isLocked
                              ? `${empLabel} · ${shift.startTime} - ${shift.endTime} — Journée verrouillée`
                              : `${empLabel} · ${shift.startTime} - ${shift.endTime} (${formatServiceLabel(shift.service, operationMode)}) — Cliquer pour éditer`
                          }
                          className={`w-full h-full rounded-md border px-2 py-1 text-left overflow-hidden flex flex-col justify-center hover:brightness-97 transition-all ${
                            isPinned ? "ring-1 ring-warning" : ""
                          } ${isLocked ? "cursor-not-allowed" : "cursor-pointer"}`}
                        >
                          <div className="flex items-center gap-1 text-[11px] font-bold text-fg truncate">
                            <ServiceIcon service={shift.service} size="sm" />
                            <span className="truncate">{empLabel}</span>
                            {shift.isAutoFilledExtra && (
                              <span className="text-[9px] font-bold px-1 rounded bg-warning-soft text-warning-fg shrink-0">
                                E
                              </span>
                            )}
                            {hasConflict && (
                              <AlertCircle
                                aria-label="Conflit détecté"
                                className="w-3.5 h-3.5 text-danger shrink-0 ml-auto"
                              />
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-1 text-[9px] text-fg-secondary tabular-nums">
                            <span className="truncate">
                              {shift.startTime} - {shift.endTime}
                            </span>
                            <span className="shrink-0">
                              {formatHours(duration)}
                            </span>
                          </div>
                        </button>
                      </div>
                    );
                  });
                })}
              </div>

              {/* Right total */}
              <div className="sticky right-0 z-10 bg-surface border-l border-border px-3 py-2 flex items-center justify-end text-[12px] font-bold text-fg tabular-nums">
                {formatHours(totalHours)}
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

          {renderSection(formatDepartmentLabel("SALLE"), "SALLE", salleRoles)}
          {renderSection(
            formatDepartmentLabel("CUISINE"),
            "CUISINE",
            cuisineRoles,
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
