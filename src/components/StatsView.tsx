import { Utensils, Wine } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { memo } from "react";
import { FALLBACK_ROLE_COLOR } from "../styles/palette";
import type {
  Database,
  PeriodMode,
  Role,
  RolesMap,
  ScheduleAnalytics,
} from "../types";
import { formatHours } from "../utils/time";
import { EmployeeStatusBadge } from "./EmployeeStatusBadge";
import { getEmployeePrimaryRole } from "./team/teamHelpers";

interface StatsViewProps {
  periodMode: PeriodMode;
  periodLabel: string;
  db: Database;
  salleRoles: Role[];
  cuisineRoles: Role[];
  rolesMap: RolesMap;
  analytics: ScheduleAnalytics;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

export const StatsView = memo(function StatsView({
  periodMode,
  periodLabel,
  db,
  salleRoles,
  cuisineRoles,
  rolesMap,
  analytics,
  onOpenEmployeeDetail,
}: StatsViewProps) {
  const extraPct =
    analytics.totalPlannedHours > 0
      ? Math.round(
          (analytics.extraHoursPlanned / analytics.totalPlannedHours) * 100,
        )
      : 0;
  const contractPct = 100 - extraPct;

  const renderRoleBars = (
    title: string,
    roles: Role[],
    iconColor: string,
    Icon: LucideIcon,
  ) => (
    <div className="rp-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Icon className={`w-4 h-4 ${iconColor}`} />
        <h3 className="text-sm font-bold text-fg">
          {title} — Heures nécessaires vs. planifiées
        </h3>
      </div>

      <div className="space-y-3.5">
        {roles.map((r) => {
          const st = analytics.roleStats[r.id];
          const gap = Math.round((st.plannedHours - st.neededHours) * 10) / 10;
          const maxVal = Math.max(st.neededHours, st.plannedHours, 1);
          const plannedWidth = Math.round((st.plannedHours / maxVal) * 100);
          const neededWidth = Math.round((st.neededHours / maxVal) * 100);

          return (
            <div key={r.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: r.color }}
                  />
                  <span className="font-semibold text-fg">{r.name}</span>
                  {st.extraHours > 0 && (
                    <span className="text-[10px] px-1.5 py-0.2 rounded rp-badge-warning">
                      dont {formatHours(st.extraHours)} Extra
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-fg-muted">
                    <strong className="text-fg">
                      {formatHours(st.plannedHours)}
                    </strong>{" "}
                    / {formatHours(st.neededHours)}
                  </span>
                  <span
                    className={`font-bold px-1.5 py-0.5 rounded ${
                      gap < 0
                        ? "bg-danger-soft text-danger-fg"
                        : gap > 0
                          ? "bg-info-soft text-info-fg"
                          : "bg-success-soft text-success-fg"
                    }`}
                  >
                    {gap > 0 ? `+${formatHours(gap)}` : formatHours(gap)}
                  </span>
                </div>
              </div>

              <div className="relative h-2.5 rounded-full bg-muted overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-fg-muted/35 border-r border-border-strong"
                  style={{ width: `${neededWidth}%` }}
                  title={`Besoin : ${formatHours(st.neededHours)}`}
                />
                <div
                  className="absolute inset-y-0 left-0 rounded-full transition-all"
                  style={{
                    width: `${plannedWidth}%`,
                    backgroundColor: r.color,
                  }}
                  title={`Planifié : ${formatHours(st.plannedHours)}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rp-card p-4">
          <div className="text-[11px] text-fg-muted">Heures nécessaires</div>
          <div className="text-xl font-bold text-fg mt-1">
            {formatHours(analytics.totalNeededHours)}
          </div>
          <div className="text-[10px] text-fg-muted capitalize mt-0.5">
            {periodLabel}
          </div>
        </div>
        <div className="rp-card p-4">
          <div className="text-[11px] text-fg-muted">Heures planifiées</div>
          <div className="text-xl font-bold text-accent mt-1">
            {formatHours(analytics.totalPlannedHours)}
          </div>
          <div className="text-[10px] text-fg-muted mt-0.5">
            Écart :{" "}
            {formatHours(
              analytics.totalPlannedHours - analytics.totalNeededHours,
            )}
          </div>
        </div>
        <div className="rp-card p-4">
          <div className="text-[11px] text-fg-muted">Taux de couverture</div>
          <div
            className={`text-xl font-bold mt-1 ${
              analytics.coverageRate < 85
                ? "text-danger"
                : analytics.coverageRate < 100
                  ? "text-warning"
                  : "text-success"
            }`}
          >
            {analytics.coverageRate}%
          </div>
          <div className="text-[10px] text-fg-muted mt-0.5">
            {analytics.understaffedSlots.length} créneau(x) incomplets
          </div>
        </div>
        <div className="rp-card p-4">
          <div className="text-[11px] text-fg-muted">Heures Extras</div>
          <div className="text-xl font-bold text-warning-fg mt-1">
            {formatHours(analytics.extraHoursPlanned)}
          </div>
          <div className="text-[10px] text-fg-muted mt-0.5">
            {extraPct}% du volume total
          </div>
        </div>
        <div className="rp-card p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] text-fg-muted">Alertes actives</div>
          <div
            className={`text-xl font-bold mt-1 ${
              analytics.alerts.length > 0 ? "text-warning" : "text-success"
            }`}
          >
            {analytics.alerts.length}
          </div>
          <div className="text-[10px] text-fg-muted mt-0.5">Non bloquantes</div>
        </div>
      </div>

      {/* Contract vs Extra breakdown */}
      <div className="rp-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-fg">
            Répartition Contrats vs. Extras
          </span>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 text-success-fg">
              <span className="w-2.5 h-2.5 rounded-full bg-success" />
              Contrats :{" "}
              <strong>{formatHours(analytics.contractHoursPlanned)}</strong> (
              {contractPct}%)
            </span>
            <span className="flex items-center gap-1.5 text-warning-fg">
              <span className="w-2.5 h-2.5 rounded-full bg-warning" />
              Extras :{" "}
              <strong>{formatHours(analytics.extraHoursPlanned)}</strong> (
              {extraPct}%)
            </span>
          </div>
        </div>
        <div className="w-full h-3 rounded-full bg-muted overflow-hidden flex">
          <div
            className="h-full bg-success transition-all"
            style={{ width: `${contractPct}%` }}
          />
          <div
            className="h-full bg-warning transition-all"
            style={{ width: `${extraPct}%` }}
          />
        </div>
      </div>

      {/* Role bars */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderRoleBars("SALLE & BAR", salleRoles, "text-accent", Wine)}
        {renderRoleBars(
          "CUISINE & PLONGE",
          cuisineRoles,
          "text-orange-400",
          Utensils,
        )}
      </div>

      {/* Employee stats table */}
      <div className="rp-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border">
          <h3 className="text-sm font-bold text-fg">
            Stats par équipier ({periodMode === "WEEK" ? "Semaine" : "Mois"})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-border text-fg-muted">
                <th className="px-4 py-3">Équipier</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3">Heures planifiées</th>
                <th className="px-4 py-3">Base contrat</th>
                <th className="px-4 py-3">Écart</th>
                <th className="px-4 py-3">Repos (sem.)</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
              {db.employees.map((emp) => {
                const h = analytics.employeeHours[emp.id] ?? 0;
                const contract =
                  emp.status === "CONTRACT"
                    ? Math.round(
                        (emp.weeklyContractHours ?? 0) *
                          analytics.weekFactor *
                          10,
                      ) / 10
                    : null;
                const diff =
                  contract !== null
                    ? Math.round((h - contract) * 10) / 10
                    : null;
                const role = getEmployeePrimaryRole(emp, rolesMap);
                const empAlertCount = analytics.alerts.filter(
                  (a) => a.employeeId === emp.id,
                ).length;

                return (
                  <tr key={emp.id} className="hover:bg-hover/70">
                    <td className="px-4 py-3 font-semibold text-fg">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{
                            backgroundColor: role?.color ?? FALLBACK_ROLE_COLOR,
                          }}
                        />
                        <span>
                          {emp.firstName} {emp.lastName}
                        </span>
                        {empAlertCount > 0 && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-warning-soft text-warning-fg">
                            {empAlertCount} alerte{empAlertCount > 1 ? "s" : ""}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {emp.status === "EXTRA" ? (
                        <EmployeeStatusBadge employee={emp} extraOnly />
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-success-soft text-success-fg">
                          Contrat
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-bold text-fg">
                      {formatHours(h)}
                    </td>
                    <td className="px-4 py-3 text-fg-muted">
                      {contract !== null ? formatHours(contract) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      {diff !== null ? (
                        <span
                          className={`font-semibold ${
                            diff > 0
                              ? "text-warning-fg"
                              : diff < 0
                                ? "text-fg-muted"
                                : "text-success-fg"
                          }`}
                        >
                          {diff > 0
                            ? `+${formatHours(diff)}`
                            : formatHours(diff)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-fg-secondary">
                      {analytics.employeeRestDays[emp.id] ?? 0} j
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => onOpenEmployeeDetail(emp.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-muted hover:bg-accent text-fg hover:text-white text-[11px] font-medium transition-colors"
                      >
                        Mini-planning
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
});
