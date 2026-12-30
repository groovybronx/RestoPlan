import { LayoutGrid, Plus, Table2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { Employee, Role, RolesMap } from "../types";
import { TeamCardsGrid } from "./team/TeamCardsGrid";
import {
  filterAndSortEmployees,
  type CategoryFilter,
  type SortField,
  type TeamFilter,
  type ViewMode,
} from "./team/teamHelpers";
import { TeamTable } from "./team/TeamTable";
import { TeamToolbar } from "./team/TeamToolbar";

interface TeamViewProps {
  employees: Employee[];
  roles: Role[];
  rolesMap: RolesMap;
  employeeHours: Record<string, number>;
  weekFactor: number;
  onCreateEmployee: () => void;
  onEditEmployee: (employee: Employee) => void;
  onDeleteEmployee: (employeeId: string) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

export function TeamView({
  employees,
  roles,
  rolesMap,
  employeeHours,
  weekFactor,
  onCreateEmployee,
  onEditEmployee,
  onDeleteEmployee,
  onOpenEmployeeDetail,
}: TeamViewProps) {
  const [filter, setFilter] = useState<TeamFilter>("ALL");
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [sortBy, setSortBy] = useState<SortField>("name");

  const filtered = useMemo(
    () =>
      filterAndSortEmployees(employees, {
        filter,
        category,
        roleFilter,
        search,
        sortBy,
        rolesMap,
        employeeHours,
        weekFactor,
      }),
    [
      employees,
      filter,
      category,
      roleFilter,
      search,
      sortBy,
      rolesMap,
      employeeHours,
      weekFactor,
    ],
  );

  const contractCount = useMemo(
    () => employees.filter((e) => e.status === "CONTRACT").length,
    [employees],
  );
  const extraCount = useMemo(
    () => employees.filter((e) => e.status === "EXTRA").length,
    [employees],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-fg">
            Équipe & Vivier d'Extras
          </h2>
          <p className="text-xs text-fg-muted">
            Gérez les contrats, plafonds individuels, repos fixes et la
            polyvalence ordonnée.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-surface border border-border rounded-xl p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label="Vue tableau"
              aria-pressed={viewMode === "table"}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                viewMode === "table"
                  ? "bg-slate-900 text-white dark:bg-slate-800 dark:text-white"
                  : "text-fg-muted hover:text-fg"
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Tableau
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              aria-label="Vue cartes"
              aria-pressed={viewMode === "cards"}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                viewMode === "cards"
                  ? "bg-slate-900 text-white dark:bg-slate-800 dark:text-white"
                  : "text-fg-muted hover:text-fg"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Cartes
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

      <TeamToolbar
        search={search}
        onSearchChange={setSearch}
        filter={filter}
        onFilterChange={setFilter}
        category={category}
        onCategoryChange={setCategory}
        roleFilter={roleFilter}
        onRoleFilterChange={setRoleFilter}
        sortBy={sortBy}
        onSortByChange={setSortBy}
        roles={roles}
        totalCount={employees.length}
        contractCount={contractCount}
        extraCount={extraCount}
      />

      {filtered.length === 0 ? (
        <div className="rp-card py-12 text-center text-xs text-fg-muted">
          Aucun équipier ne correspond à ces filtres.
        </div>
      ) : viewMode === "cards" ? (
        <TeamCardsGrid
          employees={filtered}
          rolesMap={rolesMap}
          employeeHours={employeeHours}
          weekFactor={weekFactor}
          onEditEmployee={onEditEmployee}
          onDeleteEmployee={onDeleteEmployee}
          onOpenEmployeeDetail={onOpenEmployeeDetail}
        />
      ) : (
        <TeamTable
          employees={filtered}
          rolesMap={rolesMap}
          employeeHours={employeeHours}
          weekFactor={weekFactor}
          onEditEmployee={onEditEmployee}
          onDeleteEmployee={onDeleteEmployee}
          onOpenEmployeeDetail={onOpenEmployeeDetail}
        />
      )}
    </div>
  );
}
