import { Moon, Plus, Sun } from "lucide-react";
import { Fragment, memo, useMemo } from "react";
import type { HalfDayConfigGetter } from "../domain/analytics";
import { getRoleCardTintStyle } from "../styles/palette";
import { formatDepartmentLabel } from "../utils/labels";
import type {
  Database,
  DateInfo,
  Department,
  PlanningMode,
  Role,
  ServiceType,
  Shift,
} from "../types";
import {
  calculateDurationHours,
  formatDateISO,
  formatHours,
} from "../utils/time";
import { DepartmentSectionLabel } from "./planning/DepartmentSectionLabel";
import { PlanningGridHeader } from "./planning/PlanningGridHeader";

interface PlanningByRoleViewProps {
  db: Database;
  weekDates: DateInfo[];
  weekShifts: Shift[];
  salleRoles: Role[];
  cuisineRoles: Role[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  planningMode: PlanningMode;
  onPlanningModeChange: (mode: PlanningMode) => void;
  lockedDateSet: ReadonlySet<string>;
  isWeekPublished: boolean;
  onToggleLockDate: (dateIso: string) => void;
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

export const PlanningByRoleView = memo(function PlanningByRoleView({
  db,
  weekDates,
  weekShifts,
  salleRoles,
  cuisineRoles,
  activeServices,
  getHalfDayConfig,
  planningMode,
  onPlanningModeChange,
  lockedDateSet,
  isWeekPublished,
  onToggleLockDate,
  onQuickAssign,
  onEditShift,
}: PlanningByRoleViewProps) {
  const todayIso = useMemo(() => formatDateISO(new Date()), []);

  const employeeMap = useMemo(() => {
    const map = new Map(db.employees.map((e) => [e.id, e]));
    return map;
  }, [db.employees]);

  const roleTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const s of weekShifts) {
      if (s.status !== "WORKED") continue;
      totals.set(
        s.roleId,
        (totals.get(s.roleId) ?? 0) +
          calculateDurationHours(s.startTime, s.endTime),
      );
    }
    return totals;
  }, [weekShifts]);

  const renderSection = (
    title: string,
    department: Department,
    roles: Role[],
  ) => {
    if (roles.length === 0) return null;
    return (
      <Fragment key={department}>
        <tr className="bg-subtle">
          <td
            colSpan={9}
            className="px-3 py-1.5 border-b border-border text-[10px] font-bold uppercase tracking-wider text-fg-muted"
          >
            <DepartmentSectionLabel
              department={department}
              label={title}
              count={roles.length}
              unit="postes"
            />
          </td>
        </tr>
        {roles.map((role) => {
          const totalHours = roleTotals.get(role.id) ?? 0;
          return (
            <tr
              key={role.id}
              className="bg-surface hover:bg-hover/20 transition-colors"
            >
              <th
                scope="row"
                className="sticky left-0 z-10 bg-surface border-r border-b border-border px-3 py-2 text-left min-w-[200px]"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: role.color }}
                  />
                  <span className="text-[12px] font-semibold text-fg truncate">
                    {role.name}
                  </span>
                </div>
              </th>

              {weekDates.map((d) => {
                const isToday = d.iso === todayIso;
                const isLocked = isWeekPublished || lockedDateSet.has(d.iso);
                return (
                  <td
                    key={d.iso}
                    style={
                      isToday
                        ? { backgroundColor: "var(--rp-today-bg)" }
                        : undefined
                    }
                    className="border-r border-b border-border p-1.5 align-top min-w-[132px]"
                  >
                    <div className="flex flex-col gap-1.5">
                      {activeServices.map((service) => {
                        const cfg = getHalfDayConfig(d.dayOfWeek, service);
                        if (!cfg.isOpen) return null;
                        const needed = cfg.requiredHeadcount[role.id] ?? 0;
                        const assignedShifts = weekShifts.filter(
                          (s) =>
                            s.date === d.iso &&
                            s.service === service &&
                            s.roleId === role.id &&
                            s.status === "WORKED",
                        );
                        const missing = Math.max(
                          0,
                          needed - assignedShifts.length,
                        );
                        if (needed === 0 && assignedShifts.length === 0)
                          return null;

                        return (
                          <div key={service} className="flex flex-col gap-1">
                            {assignedShifts.map((shift) => {
                              const emp = employeeMap.get(shift.employeeId);
                              return (
                                <button
                                  key={shift.id}
                                  type="button"
                                  disabled={isLocked}
                                  onClick={() => {
                                    if (!isLocked) {
                                      onEditShift(
                                        shift.employeeId,
                                        d.iso,
                                        service,
                                        shift,
                                      );
                                    }
                                  }}
                                  style={getRoleCardTintStyle(role.color, {
                                    borderAlpha: "55",
                                  })}
                                  className="rounded-md border px-2 py-1 text-left text-[10px] hover:brightness-97 transition-all"
                                >
                                  <div className="flex items-center justify-between gap-1 font-semibold text-fg">
                                    <span className="truncate">
                                      {emp
                                        ? `${emp.firstName} ${emp.lastName.charAt(0)}.`
                                        : "?"}
                                    </span>
                                    {service === "MIDI" ? (
                                      <Sun className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                                    ) : (
                                      <Moon className="w-2.5 h-2.5 text-indigo-500 shrink-0" />
                                    )}
                                  </div>
                                  <div className="text-[9px] text-fg-secondary tabular-nums">
                                    {shift.startTime} - {shift.endTime}
                                  </div>
                                </button>
                              );
                            })}

                            {missing > 0 && (
                              <button
                                type="button"
                                disabled={isLocked}
                                onClick={() =>
                                  onQuickAssign(role.id, d.iso, service)
                                }
                                className="rounded-md border border-dashed border-rose-400/70 bg-rose-50/70 dark:bg-rose-500/10 px-2 py-1 text-[10px] font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between hover:bg-rose-100 dark:hover:bg-rose-500/20 disabled:opacity-50"
                              >
                                <span className="inline-flex items-center gap-1">
                                  <Plus className="w-3 h-3" />
                                  {missing} manq. (
                                  {service === "MIDI" ? "M" : "S"})
                                </span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </td>
                );
              })}

              <td className="sticky right-0 z-10 bg-surface border-l border-b border-border px-3 py-2 text-right font-bold text-fg tabular-nums">
                {formatHours(totalHours)}
              </td>
            </tr>
          );
        })}
      </Fragment>
    );
  };

  return (
    <div className="rp-grid-frame print-clean">
      <div className="overflow-auto max-h-[calc(100vh-120px)]">
        <table className="w-full border-separate border-spacing-0 text-xs">
          <PlanningGridHeader
            weekDates={weekDates}
            todayIso={todayIso}
            planningMode={planningMode}
            onPlanningModeChange={onPlanningModeChange}
            lockedDateSet={lockedDateSet}
            isWeekPublished={isWeekPublished}
            onToggleLockDate={onToggleLockDate}
          />

          <tbody>
            {renderSection(formatDepartmentLabel("SALLE"), "SALLE", salleRoles)}
            {renderSection(
              formatDepartmentLabel("CUISINE"),
              "CUISINE",
              cuisineRoles,
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
});
