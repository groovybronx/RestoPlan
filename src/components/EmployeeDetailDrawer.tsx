import { AlertTriangle, Printer, Share2, X } from "lucide-react";
import { STATUS_META } from "../data/defaults";
import type {
  Employee,
  OperationMode,
  PeriodMode,
  RolesMap,
  ScheduleAnalytics,
  Shift,
} from "../types";
import { formatHours, parseISODate } from "../utils/time";

interface EmployeeDetailDrawerProps {
  employee: Employee | undefined;
  rolesMap: RolesMap;
  periodMode: PeriodMode;
  periodLabel: string;
  periodShifts: Shift[];
  analytics: ScheduleAnalytics;
  operationMode: OperationMode;
  onClose: () => void;
  onCopySuccess: () => void;
}

export function EmployeeDetailDrawer({
  employee,
  rolesMap,
  periodMode,
  periodLabel,
  periodShifts,
  analytics,
  operationMode,
  onClose,
  onCopySuccess,
}: EmployeeDetailDrawerProps) {
  if (!employee) return null;

  const empShifts = periodShifts
    .filter((s) => s.employeeId === employee.id)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.service.localeCompare(b.service),
    );

  const totalH = analytics.employeeHours[employee.id] ?? 0;
  const contractH =
    employee.status === "CONTRACT"
      ? Math.round(
          (employee.weeklyContractHours ?? 0) * analytics.weekFactor * 10,
        ) / 10
      : null;
  const empAlerts = analytics.alerts.filter(
    (a) => a.employeeId === employee.id,
  );
  const sortedSkills = [...employee.skills].sort(
    (a, b) => a.priority - b.priority,
  );

  const handleCopyText = (): void => {
    const lines = [
      `📅 Planning de ${employee.firstName} ${employee.lastName} (${periodLabel})`,
      `Total : ${formatHours(totalH)}${contractH ? ` / ${formatHours(contractH)}` : ""}`,
      "--------------------------------",
    ];
    if (empShifts.length === 0) {
      lines.push("Aucun créneau planifié.");
    } else {
      for (const s of empShifts) {
        const d = parseISODate(s.date).toLocaleDateString("fr-FR", {
          weekday: "short",
          day: "2-digit",
          month: "2-digit",
        });
        const srv =
          s.service === "MIDI"
            ? operationMode === "CONTINU"
              ? "Continu"
              : "Midi"
            : "Soir";
        const role = rolesMap[s.roleId]?.name ?? "";
        const st =
          s.status === "WORKED"
            ? `${s.startTime}-${s.endTime} (${role})`
            : STATUS_META[s.status].label;
        lines.push(`${d} · ${srv} : ${st}`);
      }
    }
    void navigator.clipboard?.writeText(lines.join("\n")).then(onCopySuccess);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
      <div className="w-full max-w-md bg-[#111827] border-l border-slate-800 h-full flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-white">
                {employee.firstName} {employee.lastName}
              </h3>
              {employee.status === "EXTRA" && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  EXTRA
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 capitalize mt-0.5">
              {periodMode === "WEEK" ? "Semaine" : "Mois"} : {periodLabel}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3 text-center">
              <div className="text-[10px] text-slate-400">Planifié</div>
              <div className="text-base font-bold text-white mt-0.5">
                {formatHours(totalH)}
              </div>
            </div>
            <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3 text-center">
              <div className="text-[10px] text-slate-400">
                {employee.status === "CONTRACT" ? "Contrat" : "Max sem."}
              </div>
              <div className="text-base font-bold text-slate-300 mt-0.5">
                {formatHours(contractH ?? employee.maxHoursPerWeek)}
              </div>
            </div>
            <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3 text-center">
              <div className="text-[10px] text-slate-400">Repos (sem.)</div>
              <div className="text-base font-bold text-emerald-300 mt-0.5">
                {analytics.employeeRestDays[employee.id] ?? 0}j
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Polyvalence & Plafonds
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
            <p className="text-[11px] text-slate-400">
              Max jour :{" "}
              <strong className="text-slate-200">
                {employee.maxHoursPerDay}h
              </strong>{" "}
              · Max semaine :{" "}
              <strong className="text-slate-200">
                {employee.maxHoursPerWeek}h
              </strong>
            </p>
          </div>

          {empAlerts.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                Alertes actives ({empAlerts.length})
              </div>
              {empAlerts.map((a) => (
                <div
                  key={a.id}
                  className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                  <span>{a.message}</span>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Mini-planning ({empShifts.length} créneaux)
            </div>
            <div className="space-y-1.5">
              {empShifts.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#0B0F19] border border-slate-800 text-xs text-slate-500 text-center">
                  Aucun créneau sur cette période.
                </div>
              ) : (
                empShifts.map((s) => {
                  const r = rolesMap[s.roleId];
                  const d = parseISODate(s.date).toLocaleDateString("fr-FR", {
                    weekday: "short",
                    day: "2-digit",
                    month: "2-digit",
                  });
                  const srv =
                    s.service === "MIDI"
                      ? operationMode === "CONTINU"
                        ? "Continu"
                        : "Midi"
                      : "Soir";
                  const isWorked = s.status === "WORKED";
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0B0F19] border border-slate-800 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white capitalize min-w-[78px]">
                          {d}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          {srv}
                        </span>
                      </div>
                      {isWorked ? (
                        <div className="flex items-center gap-2">
                          <span
                            className="text-[10px] font-semibold px-2 py-0.5 rounded"
                            style={{
                              backgroundColor: `${r?.color ?? "#64748B"}25`,
                              color: r?.color ?? "#fff",
                            }}
                          >
                            {r?.name}
                          </span>
                          <span className="text-slate-300 font-medium">
                            {s.startTime}–{s.endTime}
                          </span>
                        </div>
                      ) : (
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${STATUS_META[s.status].badge}`}
                        >
                          {STATUS_META[s.status].label}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-800 flex items-center gap-2 bg-[#0B0F19]">
          <button
            onClick={handleCopyText}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            <Share2 className="w-4 h-4" />
            Copier le planning (texte)
          </button>
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
            title="Imprimer"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
