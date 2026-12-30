import { Lock, LockOpen, Moon, Plus, Sun, Utensils, Wine } from "lucide-react";
import { Fragment, memo, useMemo } from "react";
import type { HalfDayConfigGetter } from "../domain/analytics";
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
        <tr className="bg-[var(--rp-bg-subtle)]">
          <td
            colSpan={9}
            className="px-3 py-1.5 border-b border-[var(--rp-border)] text-[10px] font-bold uppercase tracking-wider text-[var(--rp-text-muted)]"
          >
            <span className="inline-flex items-center gap-1.5">
              {department === "SALLE" ? (
                <Wine className="w-3 h-3 text-sky-500" />
              ) : (
                <Utensils className="w-3 h-3 text-amber-500" />
              )}
              {title} · {roles.length} postes
            </span>
          </td>
        </tr>
        {roles.map((role) => {
          const totalHours = roleTotals.get(role.id) ?? 0;
          return (
            <tr
              key={role.id}
              className="bg-[var(--rp-bg-surface)] hover:bg-[var(--rp-bg-hover)]/20 transition-colors"
            >
              <th
                scope="row"
                className="sticky left-0 z-10 bg-[var(--rp-bg-surface)] border-r border-b border-[var(--rp-border)] px-3 py-2 text-left min-w-[200px]"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: role.color }}
                  />
                  <span className="text-[12px] font-semibold text-[var(--rp-text-primary)] truncate">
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
                    className="border-r border-b border-[var(--rp-border)] p-1.5 align-top min-w-[132px]"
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
                                  style={{
                                    backgroundColor: `${role.color}22`,
                                    boxShadow: `inset 3px 0 0 ${role.color}`,
                                    borderColor: `${role.color}55`,
                                  }}
                                  className="rounded-md border px-2 py-1 text-left text-[10px] hover:brightness-97 transition-all"
                                >
                                  <div className="flex items-center justify-between gap-1 font-semibold text-[var(--rp-text-primary)]">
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
                                  <div className="text-[9px] text-[var(--rp-text-secondary)] tabular-nums">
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

              <td className="sticky right-0 z-10 bg-[var(--rp-bg-surface)] border-l border-b border-[var(--rp-border)] px-3 py-2 text-right font-bold text-[var(--rp-text-primary)] tabular-nums">
                {formatHours(totalHours)}
              </td>
            </tr>
          );
        })}
      </Fragment>
    );
  };

  return (
    <div className="bg-[var(--rp-bg-surface)] border border-[var(--rp-border)] rounded-xl overflow-hidden shadow-xs print-clean">
      <div className="overflow-auto max-h-[calc(100vh-120px)]">
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-20 bg-[var(--rp-bg-surface)]">
            <tr>
              <th className="sticky left-0 z-30 bg-[var(--rp-bg-surface)] border-r border-b border-[var(--rp-border)] px-3 py-2 text-left align-bottom min-w-[200px]">
                <div className="flex items-center gap-3 text-[12px]">
                  <button
                    type="button"
                    onClick={() => onPlanningModeChange("EMPLOYEE")}
                    className={`relative pb-1.5 font-semibold transition-colors ${
                      planningMode === "EMPLOYEE"
                        ? "text-[var(--rp-text-primary)]"
                        : "text-[var(--rp-text-muted)] hover:text-[var(--rp-text-primary)]"
                    }`}
                  >
                    Employés
                    {planningMode === "EMPLOYEE" && (
                      <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlanningModeChange("ROLE")}
                    className={`relative pb-1.5 font-semibold transition-colors ${
                      planningMode === "ROLE"
                        ? "text-[var(--rp-text-primary)]"
                        : "text-[var(--rp-text-muted)] hover:text-[var(--rp-text-primary)]"
                    }`}
                  >
                    Postes
                    {planningMode === "ROLE" && (
                      <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t" />
                    )}
                  </button>
                </div>
              </th>

              {weekDates.map((d) => {
                const isToday = d.iso === todayIso;
                const isDayLocked = lockedDateSet.has(d.iso);
                const effectivelyLocked = isWeekPublished || isDayLocked;
                return (
                  <th
                    key={d.iso}
                    style={
                      isToday
                        ? { backgroundColor: "var(--rp-today-bg)" }
                        : undefined
                    }
                    className="bg-[var(--rp-bg-surface)] border-r border-b border-[var(--rp-border)] px-2 py-2 font-medium min-w-[132px]"
                  >
                    <div className="flex items-center justify-center gap-1.5 text-[12px]">
                      <span
                        className={
                          isToday
                            ? "font-semibold text-blue-700 dark:text-blue-300"
                            : "text-[var(--rp-text-secondary)]"
                        }
                      >
                        {d.short}.
                      </span>
                      <span
                        className={
                          isToday
                            ? "inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-600 text-white font-bold text-[11px]"
                            : "font-semibold text-[var(--rp-text-primary)]"
                        }
                      >
                        {d.dayNum}
                      </span>
                      <span className="text-[var(--rp-text-muted)]">
                        {d.monthShort}
                      </span>
                    </div>
                    <div className="no-print flex items-center justify-end mt-1">
                      <button
                        type="button"
                        disabled={isWeekPublished}
                        onClick={() => onToggleLockDate(d.iso)}
                        className={`p-0.5 rounded transition-colors ${
                          effectivelyLocked
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-[var(--rp-text-muted)]/60 hover:text-[var(--rp-text-primary)]"
                        }`}
                        aria-label={
                          isDayLocked
                            ? `Déverrouiller le ${d.label}`
                            : `Verrouiller le ${d.label}`
                        }
                      >
                        {effectivelyLocked ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <LockOpen className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </th>
                );
              })}

              <th className="sticky right-0 z-30 bg-[var(--rp-bg-surface)] border-l border-b border-[var(--rp-border)] px-3 py-2 text-right font-semibold text-[var(--rp-text-primary)] min-w-[100px]">
                Total
              </th>
            </tr>
          </thead>

          <tbody>
            {renderSection("Salle", "SALLE", salleRoles)}
            {renderSection("Cuisine", "CUISINE", cuisineRoles)}
          </tbody>
        </table>
      </div>
    </div>
  );
});
