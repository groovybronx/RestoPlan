import { CalendarDays, Coffee, Table2 } from "lucide-react";
import { useMemo } from "react";
import { STATUS_META } from "../../data/defaults";
import {
  ABSENCE_TYPE_META,
  getEmployeeSlotBlockReason,
} from "../../domain/absences";
import {
  FALLBACK_ROLE_COLOR,
  getRoleCardTintStyle,
} from "../../styles/palette";
import type {
  Absence,
  CalendarWeek,
  DateInfo,
  Employee,
  OperationMode,
  PeriodMode,
  RolesMap,
  Shift,
} from "../../types";
import {
  calculateDurationHours,
  DAYS,
  DEFAULT_LOCALE,
  formatDateISO,
  formatHours,
  formatServiceLabel,
  parseISODate,
} from "../../utils/time";

export type EmployeeScheduleViewMode = "table" | "agenda";

interface EmployeeScheduleViewProps {
  employee: Employee;
  shifts: Shift[];
  absences: Absence[];
  totalHours: number;
  rolesMap: RolesMap;
  operationMode: OperationMode;
  periodMode: PeriodMode;
  weekDates: DateInfo[];
  monthWeeks: CalendarWeek[];
  viewMode: EmployeeScheduleViewMode;
  onViewModeChange: (mode: EmployeeScheduleViewMode) => void;
}

export function EmployeeScheduleView({
  employee,
  shifts,
  absences,
  totalHours,
  rolesMap,
  operationMode,
  periodMode,
  weekDates,
  monthWeeks,
  viewMode,
  onViewModeChange,
}: EmployeeScheduleViewProps) {
  const todayIso = useMemo(() => formatDateISO(new Date()), []);

  const shiftsByDate = useMemo(() => {
    const map = new Map<string, Shift[]>();
    for (const shift of shifts) {
      const list = map.get(shift.date);
      if (list) list.push(shift);
      else map.set(shift.date, [shift]);
    }
    for (const list of map.values()) {
      list.sort((a, b) =>
        a.service === b.service
          ? a.startTime.localeCompare(b.startTime)
          : a.service === "MIDI"
            ? -1
            : 1,
      );
    }
    return map;
  }, [shifts]);

  const agendaWeeks: CalendarWeek[] = useMemo(() => {
    if (periodMode === "MONTH") return monthWeeks;
    const days: CalendarWeek["days"] = weekDates.map((d) => ({
      ...d,
      inCurrentMonth: true,
    }));
    return [{ mondayIso: weekDates[0]?.iso ?? "", days }];
  }, [periodMode, monthWeeks, weekDates]);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
          Mini-planning ({shifts.length} créneau{shifts.length > 1 ? "x" : ""})
        </div>

        <div
          role="tablist"
          aria-label="Mode d'affichage du planning"
          className="inline-flex rounded-lg border border-border bg-subtle p-0.5 gap-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "table"}
            onClick={() => onViewModeChange("table")}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
              viewMode === "table"
                ? "bg-surface text-fg shadow-sm"
                : "text-fg-muted hover:text-fg"
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            Tableau
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "agenda"}
            onClick={() => onViewModeChange("agenda")}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
              viewMode === "agenda"
                ? "bg-surface text-fg shadow-sm"
                : "text-fg-muted hover:text-fg"
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            Agenda
          </button>
        </div>
      </div>

      {viewMode === "table" ? (
        shifts.length === 0 ? (
          <div className="p-4 rounded-xl bg-subtle border border-border text-xs text-fg-muted text-center">
            Aucun créneau sur cette période.
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-subtle border-b border-border text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-2">Service</th>
                    <th className="py-2 px-2">Poste / Statut</th>
                    <th className="py-2 px-2 text-right">Horaires</th>
                    <th className="py-2 px-3 text-right">Durée</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {shifts.map((s) => {
                    const role = rolesMap[s.roleId];
                    const dateLabel = parseISODate(s.date).toLocaleDateString(
                      DEFAULT_LOCALE,
                      {
                        weekday: "short",
                        day: "2-digit",
                        month: "2-digit",
                      },
                    );
                    const srv = formatServiceLabel(s.service, operationMode);
                    const isWorked = s.status === "WORKED";
                    const duration = isWorked
                      ? calculateDurationHours(s.startTime, s.endTime)
                      : 0;
                    const color = role?.color ?? FALLBACK_ROLE_COLOR;

                    return (
                      <tr
                        key={s.id}
                        className="hover:bg-hover/40 transition-colors"
                      >
                        <td className="py-2 px-3 font-semibold text-fg capitalize whitespace-nowrap">
                          {dateLabel}
                        </td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-fg-secondary font-medium">
                            {srv}
                          </span>
                        </td>
                        <td className="py-2 px-2">
                          {isWorked ? (
                            <span
                              className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded whitespace-nowrap"
                              style={{
                                backgroundColor: `${color}22`,
                                color,
                                border: `1px solid ${color}45`,
                              }}
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: color }}
                              />
                              {role?.name ?? "Poste"}
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${STATUS_META[s.status].badge}`}
                            >
                              {STATUS_META[s.status].label}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right text-fg-secondary font-medium tabular-nums whitespace-nowrap">
                          {isWorked ? `${s.startTime}–${s.endTime}` : "—"}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-fg tabular-nums whitespace-nowrap">
                          {isWorked ? formatHours(duration) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-subtle border-t border-border text-[11px] font-bold text-fg">
                    <td colSpan={4} className="py-2 px-3 text-fg-secondary">
                      Total planifié (net)
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums">
                      {formatHours(totalHours)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )
      ) : (
        <div className="rounded-xl border border-border bg-surface overflow-hidden">
          <div className="grid grid-cols-7 border-b border-border bg-subtle">
            {DAYS.map((d) => (
              <div
                key={d.index}
                className="py-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-fg-muted border-r last:border-r-0 border-border"
              >
                {d.short}
              </div>
            ))}
          </div>

          <div className="divide-y divide-border">
            {agendaWeeks.map((week) => (
              <div key={week.mondayIso} className="grid grid-cols-7">
                {week.days.map((day) => {
                  const dayShifts = shiftsByDate.get(day.iso) ?? [];
                  const isToday = day.iso === todayIso;
                  const block =
                    dayShifts.length === 0
                      ? getEmployeeSlotBlockReason(
                          absences,
                          employee.id,
                          day.iso,
                          day.dayOfWeek,
                          employee.fixedSchedule,
                          undefined,
                          operationMode === "CONTINU"
                            ? ["MIDI"]
                            : ["MIDI", "SOIR"],
                        )
                      : null;

                  return (
                    <div
                      key={day.iso}
                      style={
                        isToday
                          ? { backgroundColor: "var(--rp-today-bg)" }
                          : undefined
                      }
                      className={`p-1 border-r last:border-r-0 border-border flex flex-col gap-1 ${
                        periodMode === "MONTH"
                          ? "min-h-[78px]"
                          : "min-h-[112px]"
                      } ${!day.inCurrentMonth ? "opacity-40 bg-subtle/40" : ""}`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-[10px] font-semibold leading-none ${
                            isToday
                              ? "inline-flex items-center justify-center w-5 h-5 rounded-full bg-blue-600 text-white font-bold"
                              : "text-fg-secondary"
                          }`}
                        >
                          {day.dayNum}
                        </span>
                        {periodMode !== "MONTH" && (
                          <span className="text-[9px] text-fg-muted">
                            {day.monthShort}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-1 flex-1">
                        {dayShifts.map((shift) => {
                          const role = rolesMap[shift.roleId];
                          const color = role?.color ?? FALLBACK_ROLE_COLOR;
                          const srvShort = formatServiceLabel(
                            shift.service,
                            operationMode,
                            "short",
                          );

                          if (shift.status !== "WORKED") {
                            const meta = STATUS_META[shift.status];
                            return (
                              <div
                                key={shift.id}
                                title={`${meta.label} (${formatServiceLabel(shift.service, operationMode)})`}
                                className={`rounded border px-1 py-0.5 text-[9px] font-bold flex items-center justify-between gap-0.5 leading-tight ${meta.badge}`}
                              >
                                <span className="truncate">{meta.short}</span>
                                <span className="opacity-75 text-[8px]">
                                  {srvShort}
                                </span>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={shift.id}
                              title={`${shift.startTime}–${shift.endTime} · ${role?.name ?? "Poste"} (${formatServiceLabel(shift.service, operationMode)})`}
                              style={getRoleCardTintStyle(color, {
                                borderAlpha: "55",
                              })}
                              className="rounded border px-1 py-0.5 text-[9px] leading-tight"
                            >
                              <div className="font-bold text-fg tabular-nums truncate">
                                {shift.startTime.slice(0, 5)}–
                                {shift.endTime.slice(0, 5)}
                              </div>
                              <div className="text-[8px] text-fg-secondary truncate">
                                {role?.name ?? "Poste"}
                              </div>
                            </div>
                          );
                        })}

                        {dayShifts.length === 0 && block && (
                          <div
                            title={block.detail}
                            className={`rounded border border-l-[3px] px-1 py-1 text-[9px] font-semibold flex items-center justify-center gap-0.5 text-center leading-tight ${
                              block.kind === "FIXED_REST"
                                ? "rp-rest-hatch border-slate-400 dark:border-slate-500 border-l-slate-600 dark:border-l-slate-300 text-fg"
                                : block.absence
                                  ? ABSENCE_TYPE_META[block.absence.type].cellBg
                                  : ABSENCE_TYPE_META.CONGE_PAYE.cellBg
                            }`}
                          >
                            {block.kind === "FIXED_REST" && (
                              <Coffee className="w-2.5 h-2.5 shrink-0" />
                            )}
                            <span className="truncate">{block.short}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
