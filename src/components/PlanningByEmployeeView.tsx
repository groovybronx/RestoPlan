import { AlertTriangle, Plus, Utensils, Wine } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Fragment } from "react";
import { STATUS_META } from "../data/defaults";
import type { HalfDayConfigGetter } from "../domain/analytics";
import type {
  Database,
  DateInfo,
  Department,
  Employee,
  Role,
  RolesMap,
  ScheduleAnalytics,
  ServiceType,
  Shift,
} from "../types";
import { formatHours } from "../utils/time";

interface PlanningByEmployeeViewProps {
  db: Database;
  weekDates: DateInfo[];
  weekShifts: Shift[];
  rolesMap: RolesMap;
  salleRoles: Role[];
  cuisineRoles: Role[];
  salleEmployees: Employee[];
  cuisineEmployees: Employee[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  analytics: ScheduleAnalytics;
  onCellClick: (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
    existingShift: Shift | null,
  ) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
  onOpenAlerts: () => void;
}

export function PlanningByEmployeeView({
  db,
  weekDates,
  weekShifts,
  rolesMap,
  salleRoles,
  cuisineRoles,
  salleEmployees,
  cuisineEmployees,
  activeServices,
  getHalfDayConfig,
  analytics,
  onCellClick,
  onOpenEmployeeDetail,
  onOpenAlerts,
}: PlanningByEmployeeViewProps) {
  const renderSection = (
    title: string,
    deptKey: Department,
    employees: Employee[],
    roles: Role[],
    accentClass: string,
    badgeBg: string,
    Icon: LucideIcon,
  ) => (
    <Fragment key={deptKey}>
      <tr
        className={
          deptKey === "SALLE" ? "bg-indigo-950/35" : "bg-orange-950/30"
        }
      >
        <td
          colSpan={1 + weekDates.length * activeServices.length + 1}
          className="px-4 py-2.5 border-y border-slate-700/80"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className={`p-1.5 rounded-lg border ${badgeBg}`}>
                <Icon className="w-4 h-4" />
              </span>
              <span
                className={`text-xs font-extrabold uppercase tracking-widest ${accentClass}`}
              >
                {title}
              </span>
              <span className="text-[11px] text-slate-400">
                ({employees.length})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {roles.map((r) => (
                <span
                  key={r.id}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border bg-[#0B0F19]/60"
                  style={{ borderColor: `${r.color}55`, color: r.color }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: r.color }}
                  />
                  {r.name}
                </span>
              ))}
            </div>
          </div>
        </td>
      </tr>

      {employees.map((emp) => {
        const totalH = analytics.employeeHours[emp.id] ?? 0;
        const targetH = emp.weeklyContractHours ?? emp.maxHoursPerWeek;
        const pct =
          targetH > 0 ? Math.min(100, Math.round((totalH / targetH) * 100)) : 0;
        const isOverMax = totalH > emp.maxHoursPerWeek;
        const isOverContract =
          emp.status === "CONTRACT" &&
          emp.weeklyContractHours !== null &&
          totalH > emp.weeklyContractHours;
        const sortedSkills = [...emp.skills].sort(
          (a, b) => a.priority - b.priority,
        );
        const primaryRole = sortedSkills[0]
          ? rolesMap[sortedSkills[0].roleId]
          : undefined;
        const empAlerts = analytics.alerts.filter(
          (a) => a.employeeId === emp.id,
        );

        return (
          <tr
            key={emp.id}
            className={`group border-b border-slate-800/70 transition-colors ${
              deptKey === "SALLE"
                ? "bg-[#0F1626]/60 hover:bg-indigo-950/20"
                : "bg-[#14131B]/60 hover:bg-orange-950/15"
            }`}
          >
            <td className="sticky left-0 z-10 bg-[#111827] group-hover:bg-[#161F33] px-3 py-2.5 border-r border-slate-800 min-w-[205px]">
              <div className="flex items-start justify-between gap-2">
                <button
                  onClick={() => onOpenEmployeeDetail(emp.id)}
                  className="text-left min-w-0 hover:opacity-90"
                  title="Ouvrir le mini-planning individuel"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: primaryRole?.color ?? "#64748B",
                      }}
                    />
                    <span className="text-xs font-semibold text-white truncate underline-offset-2 group-hover:underline">
                      {emp.firstName} {emp.lastName}
                    </span>
                    {emp.status === "EXTRA" ? (
                      <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        EXTRA
                      </span>
                    ) : (
                      <span className="shrink-0 text-[9px] font-medium px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                        {emp.weeklyContractHours}h
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 mt-1">
                    {sortedSkills.slice(0, 2).map((sk, i) => {
                      const role = rolesMap[sk.roleId];
                      if (!role) return null;
                      return (
                        <span
                          key={sk.roleId}
                          className="text-[9px] px-1.5 py-0.2 rounded font-medium"
                          style={{
                            backgroundColor: `${role.color}1F`,
                            color: role.color,
                            border: `1px solid ${role.color}40`,
                          }}
                        >
                          {i + 1}. {role.name}
                        </span>
                      );
                    })}
                  </div>
                </button>
                {empAlerts.length > 0 && (
                  <button
                    onClick={onOpenAlerts}
                    className={`shrink-0 p-1 rounded-md ${
                      empAlerts.some((a) => a.severity === "ERROR")
                        ? "bg-rose-500/20 text-rose-400"
                        : "bg-amber-500/20 text-amber-400"
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </td>

            {weekDates.map((dObj) =>
              activeServices.map((srv) => {
                const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
                if (!cfg.isOpen) {
                  return (
                    <td
                      key={`${dObj.iso}_${srv}`}
                      className="px-1 py-2 border-r border-slate-800/60 bg-slate-950/70 text-center min-w-[92px]"
                    >
                      <span className="text-[10px] font-medium text-slate-600 select-none">
                        Fermé
                      </span>
                    </td>
                  );
                }

                const shift = weekShifts.find(
                  (s) =>
                    s.employeeId === emp.id &&
                    s.date === dObj.iso &&
                    s.service === srv,
                );
                if (!shift) {
                  return (
                    <td
                      key={`${dObj.iso}_${srv}`}
                      onClick={() => onCellClick(emp.id, dObj.iso, srv, null)}
                      className="px-1 py-1.5 border-r border-slate-800/60 cursor-pointer hover:bg-slate-800/50 min-w-[92px]"
                    >
                      <div className="h-12 rounded-lg border border-dashed border-transparent hover:border-slate-700 flex items-center justify-center opacity-0 hover:opacity-100">
                        <Plus className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                    </td>
                  );
                }

                const role = rolesMap[shift.roleId];
                const isWorked = shift.status === "WORKED";
                const meta = STATUS_META[shift.status];

                return (
                  <td
                    key={`${dObj.iso}_${srv}`}
                    onClick={() => onCellClick(emp.id, dObj.iso, srv, shift)}
                    className="px-1 py-1.5 border-r border-slate-800/60 cursor-pointer min-w-[92px]"
                  >
                    {isWorked ? (
                      <div
                        className="h-12 rounded-lg px-2 py-1 flex flex-col justify-between transition-all hover:scale-[1.03]"
                        style={{
                          backgroundColor: `${role?.color ?? "#64748B"}22`,
                          border: `1px solid ${role?.color ?? "#64748B"}66`,
                          boxShadow: `inset 3px 0 0 ${role?.color ?? "#64748B"}`,
                        }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-[10px] font-bold truncate"
                            style={{ color: role?.color ?? "#e2e8f0" }}
                          >
                            {role?.name ?? "Poste"}
                          </span>
                          {shift.isAutoFilledExtra && (
                            <span className="shrink-0 text-[8px] font-extrabold px-1 rounded bg-amber-500/30 text-amber-200">
                              AUTO
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-medium text-slate-300 leading-none">
                          {shift.startTime}–{shift.endTime}
                        </span>
                      </div>
                    ) : (
                      <div
                        className={`h-12 rounded-lg px-2 flex flex-col items-center justify-center border text-[10px] font-semibold ${meta.badge}`}
                      >
                        <span>{meta.short}</span>
                      </div>
                    )}
                  </td>
                );
              }),
            )}

            <td className="px-3 py-2.5 min-w-[120px] bg-[#111827] border-l border-slate-800">
              <div className="flex items-center justify-between text-xs font-semibold mb-1">
                <span
                  className={
                    isOverMax
                      ? "text-rose-400"
                      : isOverContract
                        ? "text-amber-400"
                        : "text-white"
                  }
                >
                  {formatHours(totalH)}
                </span>
                <span className="text-[10px] text-slate-400 font-normal">
                  {emp.status === "CONTRACT"
                    ? `/ ${emp.weeklyContractHours}h`
                    : `max ${emp.maxHoursPerWeek}h`}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    isOverMax
                      ? "bg-rose-500"
                      : isOverContract
                        ? "bg-amber-500"
                        : emp.status === "EXTRA"
                          ? "bg-amber-400"
                          : "bg-emerald-500"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              {emp.status === "CONTRACT" && (
                <p className="text-[9px] text-slate-500 mt-1">
                  Repos : {analytics.employeeRestDays[emp.id] ?? 0}j /{" "}
                  {db.settings.minWeeklyRestDays}j
                </p>
              )}
            </td>
          </tr>
        );
      })}
    </Fragment>
  );

  return (
    <div className="bg-[#111827] border border-slate-800 rounded-2xl overflow-hidden shadow-xl print-clean">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[#0B0F19] border-b border-slate-800">
              <th
                rowSpan={2}
                className="sticky left-0 z-20 bg-[#0B0F19] px-3 py-3 text-xs font-bold uppercase tracking-wider text-slate-400 border-r border-slate-800 min-w-[205px]"
              >
                Équipe / Polyvalence
              </th>
              {weekDates.map((dObj) => (
                <th
                  key={dObj.iso}
                  colSpan={activeServices.length}
                  className="px-2 py-2.5 text-center text-xs font-bold text-white border-r border-slate-800"
                >
                  {dObj.short} {dObj.dayNum} {dObj.monthShort}
                </th>
              ))}
              <th
                rowSpan={2}
                className="px-3 py-3 text-center text-xs font-bold uppercase tracking-wider text-slate-400 border-l border-slate-800 min-w-[120px]"
              >
                Total
              </th>
            </tr>
            <tr className="bg-[#0F172A] border-b border-slate-800">
              {weekDates.map((dObj) =>
                activeServices.map((srv) => {
                  const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
                  return (
                    <th
                      key={`${dObj.iso}_${srv}`}
                      className={`px-1 py-1.5 text-center text-[10px] font-semibold border-r border-slate-800/70 ${
                        cfg.isOpen
                          ? "text-slate-300"
                          : "text-slate-600 bg-slate-950/70"
                      }`}
                    >
                      <div>
                        {srv === "MIDI"
                          ? db.settings.operationMode === "CONTINU"
                            ? "Continu"
                            : "Midi"
                          : "Soir"}
                      </div>
                      <div className="text-[9px] font-normal text-slate-500">
                        {cfg.isOpen
                          ? `${cfg.startTime}–${cfg.endTime}`
                          : "Fermé"}
                      </div>
                    </th>
                  );
                }),
              )}
            </tr>
          </thead>
          <tbody>
            {renderSection(
              "SALLE & BAR",
              "SALLE",
              salleEmployees,
              salleRoles,
              "text-indigo-300",
              "bg-indigo-500/20 text-indigo-300 border-indigo-500/30",
              Wine,
            )}
            {renderSection(
              "CUISINE & PLONGE",
              "CUISINE",
              cuisineEmployees,
              cuisineRoles,
              "text-orange-300",
              "bg-orange-500/20 text-orange-300 border-orange-500/30",
              Utensils,
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
