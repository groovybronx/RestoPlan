import { AlertTriangle } from "lucide-react";
import { STATUS_META } from "../../data/defaults";
import { FALLBACK_ROLE_COLOR } from "../../styles/palette";
import type {
  Employee,
  OperationMode,
  RolesMap,
  ScheduleAlert,
  Shift,
} from "../../types";
import { formatHours, parseISODate } from "../../utils/time";

interface EmployeeOverviewTabProps {
  employee: Employee;
  shifts: Shift[];
  alerts: ScheduleAlert[];
  totalHours: number;
  contractHours: number | null;
  restDays: number;
  rolesMap: RolesMap;
  operationMode: OperationMode;
}

export function EmployeeOverviewTab({
  employee,
  shifts,
  alerts,
  totalHours,
  contractHours,
  restDays,
  rolesMap,
  operationMode,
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

      <div className="space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
          Mini-planning ({shifts.length} créneaux)
        </div>
        <div className="space-y-1.5">
          {shifts.length === 0 ? (
            <div className="p-4 rounded-xl bg-subtle border border-border text-xs text-slate-500 text-center">
              Aucun créneau sur cette période.
            </div>
          ) : (
            shifts.map((s) => {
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
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-subtle border border-border text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-fg capitalize min-w-[78px]">
                      {d}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-fg-secondary">
                      {srv}
                    </span>
                  </div>
                  {isWorked ? (
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[10px] font-semibold px-2 py-0.5 rounded"
                        style={{
                          backgroundColor: `${r?.color ?? FALLBACK_ROLE_COLOR}25`,
                          color: r?.color ?? "#fff",
                        }}
                      >
                        {r?.name}
                      </span>
                      <span className="text-fg-secondary font-medium">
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
    </>
  );
}
