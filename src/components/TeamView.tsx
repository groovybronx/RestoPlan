import {
  ArrowUpDown,
  Edit3,
  LayoutGrid,
  Plus,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { Employee, EmployeeStatus, Role, RolesMap } from "../types";
import { DAYS, formatHours } from "../utils/time";

type TeamFilter = "ALL" | EmployeeStatus;
type CategoryFilter = "ALL" | "SALLE" | "CUISINE" | "MANAGERS";
type ViewMode = "cards" | "table";
type SortField = "name" | "role" | "sector" | "hours" | "delta";

interface TeamViewProps {
  employees: Employee[];
  roles: Role[];
  rolesMap: RolesMap;
  employeeHours: Record<string, number>;
  onCreateEmployee: () => void;
  onEditEmployee: (employee: Employee) => void;
  onDeleteEmployee: (employeeId: string) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

function getEmployeePrimaryRole(
  emp: Employee,
  rolesMap: RolesMap,
): Role | undefined {
  const sorted = [...emp.skills].sort((a, b) => a.priority - b.priority);
  return sorted[0] ? rolesMap[sorted[0].roleId] : undefined;
}

function isEmployeeManager(emp: Employee, rolesMap: RolesMap): boolean {
  return emp.skills.some((sk) => Boolean(rolesMap[sk.roleId]?.isManager));
}

function getContractDelta(emp: Employee, planned: number): number | null {
  if (emp.status !== "CONTRACT" || !emp.weeklyContractHours) return null;
  return Math.round((planned - emp.weeklyContractHours) * 100) / 100;
}

function formatSignedHours(delta: number): string {
  if (delta > 0) return `+${formatHours(delta)}`;
  if (delta < 0) return `-${formatHours(Math.abs(delta))}`;
  return "0h";
}

export function TeamView({
  employees,
  roles,
  rolesMap,
  employeeHours,
  onCreateEmployee,
  onEditEmployee,
  onDeleteEmployee,
  onOpenEmployeeDetail,
}: TeamViewProps) {
  const [filter, setFilter] = useState<TeamFilter>("ALL");
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [sortBy, setSortBy] = useState<SortField>("name");

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = employees.filter((emp) => {
      if (filter !== "ALL" && emp.status !== filter) return false;
      const primaryRole = getEmployeePrimaryRole(emp, rolesMap);
      const dept = primaryRole?.department ?? "SALLE";
      const manager = isEmployeeManager(emp, rolesMap);
      if (category === "SALLE" && dept !== "SALLE") return false;
      if (category === "CUISINE" && dept !== "CUISINE") return false;
      if (category === "MANAGERS" && !manager) return false;
      if (
        roleFilter !== "ALL" &&
        !emp.skills.some((sk) => sk.roleId === roleFilter)
      ) {
        return false;
      }
      if (query) {
        const full = `${emp.firstName} ${emp.lastName}`.toLowerCase();
        if (!full.includes(query)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const aRole = getEmployeePrimaryRole(a, rolesMap);
      const bRole = getEmployeePrimaryRole(b, rolesMap);
      const aPlanned = employeeHours[a.id] ?? 0;
      const bPlanned = employeeHours[b.id] ?? 0;

      switch (sortBy) {
        case "role":
          return (aRole?.name ?? "").localeCompare(bRole?.name ?? "");
        case "sector": {
          const aDept = aRole?.department ?? "SALLE";
          const bDept = bRole?.department ?? "SALLE";
          const cmp = aDept.localeCompare(bDept);
          return cmp !== 0 ? cmp : a.firstName.localeCompare(b.firstName);
        }
        case "hours":
          return bPlanned - aPlanned;
        case "delta": {
          const aDelta = getContractDelta(a, aPlanned) ?? Infinity;
          const bDelta = getContractDelta(b, bPlanned) ?? Infinity;
          return aDelta - bDelta;
        }
        case "name":
        default:
          return `${a.firstName} ${a.lastName}`.localeCompare(
            `${b.firstName} ${b.lastName}`,
          );
      }
    });
  }, [
    employees,
    filter,
    category,
    roleFilter,
    search,
    sortBy,
    rolesMap,
    employeeHours,
  ]);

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

  const categories: Array<{ id: CategoryFilter; label: string }> = [
    { id: "ALL", label: "Tous secteurs" },
    { id: "SALLE", label: "Salle" },
    { id: "CUISINE", label: "Cuisine" },
    { id: "MANAGERS", label: "Responsables" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Équipe & Vivier d'Extras
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Gérez les contrats, plafonds individuels, repos fixes et la
            polyvalence ordonnée.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              aria-label="Vue cartes"
              aria-pressed={viewMode === "cards"}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                viewMode === "cards"
                  ? "bg-slate-900 text-white dark:bg-slate-800 dark:text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Cartes
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label="Vue tableau"
              aria-pressed={viewMode === "table"}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                viewMode === "table"
                  ? "bg-slate-900 text-white dark:bg-slate-800 dark:text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Tableau
            </button>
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

      {/* Filters & sorting toolbar */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un équipier..."
              aria-label="Rechercher un équipier"
              className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 w-48"
            />
          </div>

          <div className="flex items-center bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl p-0.5 text-xs">
            {filters.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                  filter === f.id
                    ? "bg-slate-900 text-white dark:bg-slate-800 dark:text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl p-0.5 text-xs">
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setCategory(c.id)}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                  category === c.id
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filtrer par poste"
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">Tous les postes</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <ArrowUpDown className="w-3.5 h-3.5" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortField)}
              aria-label="Trier l'équipe"
              className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="name">Nom (A → Z)</option>
              <option value="role">Poste principal</option>
              <option value="sector">Secteur</option>
              <option value="hours">Heures planifiées</option>
              <option value="delta">Écart contrat</option>
            </select>
          </label>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl py-12 text-center text-xs text-slate-600 dark:text-slate-400">
          Aucun équipier ne correspond à ces filtres.
        </div>
      ) : viewMode === "cards" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((emp) => {
            const sortedSkills = [...emp.skills].sort(
              (a, b) => a.priority - b.priority,
            );
            const primaryRole = sortedSkills[0]
              ? rolesMap[sortedSkills[0].roleId]
              : undefined;
            const dept = primaryRole?.department ?? "SALLE";
            const manager = isEmployeeManager(emp, rolesMap);
            const planned = employeeHours[emp.id] ?? 0;
            const delta = getContractDelta(emp, planned);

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
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shadow-inner shrink-0"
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
                        <div className="flex flex-wrap items-center gap-1.5">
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
                          {manager && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-800 dark:text-indigo-300">
                              <ShieldCheck className="w-3 h-3" />
                              Resp.
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          Pôle {dept === "CUISINE" ? "Cuisine" : "Salle"} ·{" "}
                          {formatHours(planned)}
                          {delta !== null && (
                            <span
                              className={`ml-1.5 font-semibold ${
                                delta > 0
                                  ? "text-amber-700 dark:text-amber-300"
                                  : delta < 0
                                    ? "text-sky-700 dark:text-sky-300"
                                    : "text-emerald-700 dark:text-emerald-300"
                              }`}
                            >
                              ({formatSignedHours(delta)})
                            </span>
                          )}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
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
                          <span className="font-bold opacity-80">
                            #{idx + 1}
                          </span>
                          {role.name}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <div className="flex items-center justify-between">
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
                  {emp.fixedRestDays && emp.fixedRestDays.length > 0 && (
                    <div className="flex items-center gap-1">
                      <span className="mr-1">Repos fixes :</span>
                      {emp.fixedRestDays.map((dayIdx) => (
                        <span
                          key={dayIdx}
                          className="px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[10px] font-semibold"
                        >
                          {DAYS[dayIdx]?.short.slice(0, 2)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0B0F19] border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                  <th className="py-2.5 px-4 font-semibold">Équipier</th>
                  <th className="py-2.5 px-3 font-semibold">Statut</th>
                  <th className="py-2.5 px-3 font-semibold">Secteur / Poste</th>
                  <th className="py-2.5 px-3 font-semibold">
                    Planifié / Contrat
                  </th>
                  <th className="py-2.5 px-3 font-semibold">Plafonds</th>
                  <th className="py-2.5 px-3 font-semibold">Repos fixes</th>
                  <th className="py-2.5 px-4 font-semibold text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70 text-xs">
                {filtered.map((emp) => {
                  const primaryRole = getEmployeePrimaryRole(emp, rolesMap);
                  const dept = primaryRole?.department ?? "SALLE";
                  const manager = isEmployeeManager(emp, rolesMap);
                  const planned = employeeHours[emp.id] ?? 0;
                  const delta = getContractDelta(emp, planned);

                  return (
                    <tr
                      key={emp.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <button
                          onClick={() => onOpenEmployeeDetail(emp.id)}
                          className="font-semibold text-slate-900 dark:text-white hover:underline text-left"
                        >
                          {emp.firstName} {emp.lastName}
                        </button>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {emp.status === "EXTRA" ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                              EXTRA
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                              {emp.weeklyContractHours}h
                            </span>
                          )}
                          {manager && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-800 dark:text-indigo-300">
                              <ShieldCheck className="w-3 h-3" />
                              Resp.
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: primaryRole?.color ?? "#64748B",
                            }}
                          />
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {primaryRole?.name ?? "—"}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            · {dept === "CUISINE" ? "Cuisine" : "Salle"}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {formatHours(planned)}
                        </span>
                        {emp.weeklyContractHours && (
                          <span className="text-slate-500">
                            {" "}
                            / {emp.weeklyContractHours}h
                          </span>
                        )}
                        {delta !== null && (
                          <span
                            className={`ml-1.5 text-[11px] font-semibold ${
                              delta > 0
                                ? "text-amber-700 dark:text-amber-300"
                                : delta < 0
                                  ? "text-sky-700 dark:text-sky-300"
                                  : "text-emerald-700 dark:text-emerald-300"
                            }`}
                          >
                            {formatSignedHours(delta)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-600 dark:text-slate-400">
                        {emp.maxHoursPerDay}h/j · {emp.maxHoursPerWeek}h/s
                      </td>
                      <td className="py-2.5 px-3">
                        {emp.fixedRestDays && emp.fixedRestDays.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {emp.fixedRestDays.map((dayIdx) => (
                              <span
                                key={dayIdx}
                                className="px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[10px] font-semibold"
                              >
                                {DAYS[dayIdx]?.short.slice(0, 2)}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditEmployee(emp)}
                            aria-label={`Modifier ${emp.firstName} ${emp.lastName}`}
                            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEmployee(emp.id)}
                            aria-label={`Supprimer ${emp.firstName} ${emp.lastName}`}
                            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
