import { Plus, Utensils, Wine } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Fragment, memo } from "react";
import type { HalfDayConfigGetter } from "../domain/analytics";
import type {
  Database,
  DateInfo,
  Department,
  Role,
  ServiceType,
  Shift,
} from "../types";

interface PlanningByRoleViewProps {
  db: Database;
  weekDates: DateInfo[];
  weekShifts: Shift[];
  salleRoles: Role[];
  cuisineRoles: Role[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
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
  onQuickAssign,
  onEditShift,
}: PlanningByRoleViewProps) {
  const renderRoleSection = (
    title: string,
    deptKey: Department,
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
          colSpan={1 + weekDates.length * activeServices.length}
          className="px-4 py-2.5 border-y border-slate-700/80"
        >
          <div className="flex items-center gap-2.5">
            <span className={`p-1.5 rounded-lg border ${badgeBg}`}>
              <Icon className="w-4 h-4" />
            </span>
            <span
              className={`text-xs font-extrabold uppercase tracking-widest ${accentClass}`}
            >
              {title}
            </span>
          </div>
        </td>
      </tr>

      {roles.map((role) => (
        <tr
          key={role.id}
          className="border-b border-slate-800/70 bg-[#0F1626]/40 hover:bg-slate-900/60"
        >
          <td className="sticky left-0 z-10 bg-[#111827] px-3 py-3 border-r border-slate-800 min-w-[175px]">
            <div className="flex items-center gap-2.5">
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: role.color }}
              />
              <div>
                <div className="text-xs font-bold text-white">{role.name}</div>
                <div className="text-[10px] text-slate-500">
                  {role.department}
                </div>
              </div>
            </div>
          </td>

          {weekDates.map((dObj) =>
            activeServices.map((srv) => {
              const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
              if (!cfg.isOpen) {
                return (
                  <td
                    key={`${dObj.iso}_${srv}`}
                    className="px-1 py-2 border-r border-slate-800/60 bg-slate-950/70 text-center min-w-[118px]"
                  >
                    <span className="text-[10px] text-slate-600">Fermé</span>
                  </td>
                );
              }

              const needed = cfg.requiredHeadcount[role.id] ?? 0;
              const assignedShifts = weekShifts.filter(
                (s) =>
                  s.date === dObj.iso &&
                  s.service === srv &&
                  s.roleId === role.id &&
                  s.status === "WORKED",
              );
              const count = assignedShifts.length;
              const isUnder = count < needed;
              const isOver = count > needed && needed > 0;

              return (
                <td
                  key={`${dObj.iso}_${srv}`}
                  className="p-1.5 border-r border-slate-800/60 align-top min-w-[118px]"
                >
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${
                        needed === 0
                          ? "bg-slate-800/60 text-slate-400 border-slate-700"
                          : isUnder
                            ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                            : isOver
                              ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
                              : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                      }`}
                    >
                      {count} / {needed}
                    </span>
                    <button
                      onClick={() => onQuickAssign(role.id, dObj.iso, srv)}
                      className="p-1 rounded-md bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white transition-colors"
                      title="Assigner un équipier rapidement"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    {assignedShifts.map((sh) => {
                      const emp = db.employees.find(
                        (e) => e.id === sh.employeeId,
                      );
                      if (!emp) return null;
                      return (
                        <button
                          key={sh.id}
                          onClick={() => onEditShift(emp.id, dObj.iso, srv, sh)}
                          className="w-full text-left px-1.5 py-1 rounded-md text-[10px] font-medium flex items-center justify-between gap-1 transition-all hover:opacity-90"
                          style={{
                            backgroundColor: `${role.color}20`,
                            border: `1px solid ${role.color}50`,
                            color: "#f1f5f9",
                          }}
                        >
                          <span className="truncate">
                            {emp.firstName} {emp.lastName[0]}.
                          </span>
                          {emp.status === "EXTRA" && (
                            <span className="text-[8px] font-bold px-1 rounded bg-amber-500/30 text-amber-200">
                              E
                            </span>
                          )}
                        </button>
                      );
                    })}
                    {isUnder && (
                      <div className="text-[9px] text-rose-400/90 font-medium px-1">
                        Manque {needed - count}
                      </div>
                    )}
                  </div>
                </td>
              );
            }),
          )}
        </tr>
      ))}
    </Fragment>
  );

  return (
    <div className="bg-[#111827] border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[#0B0F19] border-b border-slate-800">
              <th
                rowSpan={2}
                className="sticky left-0 z-20 bg-[#0B0F19] px-3 py-3 text-xs font-bold uppercase tracking-wider text-slate-400 border-r border-slate-800 min-w-[175px]"
              >
                Poste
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
            </tr>
            <tr className="bg-[#0F172A] border-b border-slate-800">
              {weekDates.map((dObj) =>
                activeServices.map((srv) => (
                  <th
                    key={`${dObj.iso}_${srv}`}
                    className="px-1 py-1.5 text-center text-[10px] font-semibold text-slate-300 border-r border-slate-800/70"
                  >
                    {srv === "MIDI"
                      ? db.settings.operationMode === "CONTINU"
                        ? "Continu"
                        : "Midi"
                      : "Soir"}
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {renderRoleSection(
              "SALLE & BAR",
              "SALLE",
              salleRoles,
              "text-indigo-300",
              "bg-indigo-500/20 text-indigo-300 border-indigo-500/30",
              Wine,
            )}
            {renderRoleSection(
              "CUISINE & PLONGE",
              "CUISINE",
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
});
