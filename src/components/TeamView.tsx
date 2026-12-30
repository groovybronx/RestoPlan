import { Edit3, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { Employee, EmployeeStatus, RolesMap } from "../types";
import { formatHours } from "../utils/time";

type TeamFilter = "ALL" | EmployeeStatus;

interface TeamViewProps {
  employees: Employee[];
  rolesMap: RolesMap;
  employeeHours: Record<string, number>;
  onCreateEmployee: () => void;
  onEditEmployee: (employee: Employee) => void;
  onDeleteEmployee: (employeeId: string) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

export function TeamView({
  employees,
  rolesMap,
  employeeHours,
  onCreateEmployee,
  onEditEmployee,
  onDeleteEmployee,
  onOpenEmployeeDetail,
}: TeamViewProps) {
  const [filter, setFilter] = useState<TeamFilter>("ALL");

  const filtered = useMemo(() => {
    if (filter === "ALL") return employees;
    return employees.filter((e) => e.status === filter);
  }, [employees, filter]);

  const filters: Array<{ id: TeamFilter; label: string }> = [
    { id: "ALL", label: `Tous (${employees.length})` },
    {
      id: "CONTRACT",
      label: `Contrats (${employees.filter((e) => e.status === "CONTRACT").length})`,
    },
    {
      id: "EXTRA",
      label: `Extras (${employees.filter((e) => e.status === "EXTRA").length})`,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Équipe & Vivier d'Extras
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Gérez les contrats, plafonds individuels et la polyvalence ordonnée.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-1 text-xs">
            {filters.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  filter === f.id
                    ? "bg-slate-900 text-white dark:bg-slate-800 dark:text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            onClick={onCreateEmployee}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500 shadow-lg shadow-indigo-600/20"
          >
            <Plus className="w-4 h-4" />
            Nouvel équipier
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((emp) => {
          const sortedSkills = [...emp.skills].sort(
            (a, b) => a.priority - b.priority,
          );
          const primaryRole = sortedSkills[0]
            ? rolesMap[sortedSkills[0].roleId]
            : undefined;
          const dept = primaryRole?.department ?? "SALLE";
          const planned = employeeHours[emp.id] ?? 0;

          return (
            <div
              key={emp.id}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <button
                    onClick={() => onOpenEmployeeDetail(emp.id)}
                    className="flex items-center gap-3 text-left"
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shadow-inner"
                      style={{
                        backgroundColor: `${primaryRole?.color ?? "#64748B"}26`,
                        color: primaryRole?.color ?? "#475569",
                        border: `1px solid ${primaryRole?.color ?? "#64748B"}55`,
                      }}
                    >
                      {emp.firstName[0]}
                      {emp.lastName[0]}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white hover:underline">
                          {emp.firstName} {emp.lastName}
                        </h3>
                        {emp.status === "EXTRA" ? (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                            EXTRA
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                            {emp.weeklyContractHours}h
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                        Pôle {dept === "CUISINE" ? "Cuisine" : "Salle"} ·
                        Planifié : {formatHours(planned)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditEmployee(emp)}
                      aria-label={`Modifier ${emp.firstName} ${emp.lastName}`}
                      className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Modifier"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEmployee(emp.id)}
                      aria-label={`Supprimer ${emp.firstName} ${emp.lastName}`}
                      className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10"
                      title="Supprimer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {sortedSkills.map((sk, idx) => {
                    const role = rolesMap[sk.roleId];
                    if (!role) return null;
                    return (
                      <span
                        key={sk.roleId}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium"
                        style={{
                          backgroundColor: `${role.color}1F`,
                          color: role.color,
                          border: `1px solid ${role.color}45`,
                        }}
                      >
                        <span className="font-bold opacity-80">#{idx + 1}</span>
                        {role.name}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                <span>
                  Max jour :{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {emp.maxHoursPerDay}h
                  </strong>
                </span>
                <span>
                  Max semaine :{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {emp.maxHoursPerWeek}h
                  </strong>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
