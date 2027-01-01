import { ArrowUpDown, Search } from "lucide-react";
import type { Role } from "../../types";
import { formatDepartmentLabel } from "../../utils/labels";
import type { CategoryFilter, SortField, TeamFilter } from "./teamHelpers";

interface TeamToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  filter: TeamFilter;
  onFilterChange: (value: TeamFilter) => void;
  category: CategoryFilter;
  onCategoryChange: (value: CategoryFilter) => void;
  roleFilter: string;
  onRoleFilterChange: (value: string) => void;
  sortBy: SortField;
  onSortByChange: (value: SortField) => void;
  roles: Role[];
  totalCount: number;
  contractCount: number;
  extraCount: number;
}

const CATEGORIES: Array<{ id: CategoryFilter; label: string }> = [
  { id: "ALL", label: "Tous secteurs" },
  { id: "SALLE", label: formatDepartmentLabel("SALLE") },
  { id: "CUISINE", label: formatDepartmentLabel("CUISINE") },
  { id: "MANAGERS", label: "Responsables" },
];

export function TeamToolbar({
  search,
  onSearchChange,
  filter,
  onFilterChange,
  category,
  onCategoryChange,
  roleFilter,
  onRoleFilterChange,
  sortBy,
  onSortByChange,
  roles,
  totalCount,
  contractCount,
  extraCount,
}: TeamToolbarProps) {
  const filters: Array<{ id: TeamFilter; label: string }> = [
    { id: "ALL", label: `Tous (${totalCount})` },
    { id: "CONTRACT", label: `Contrats (${contractCount})` },
    { id: "EXTRA", label: `Extras (${extraCount})` },
  ];

  return (
    <div className="rp-card p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Rechercher un équipier..."
            aria-label="Rechercher un équipier"
            className="pl-8 pr-3 py-1.5 rounded-xl bg-subtle border border-border text-xs text-fg focus:outline-none focus:border-indigo-500 w-48"
          />
        </div>

        <div className="flex items-center rp-card-subtle p-0.5 text-xs">
          {filters.map((f) => (
            <button
              key={f.id}
              onClick={() => onFilterChange(f.id)}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                filter === f.id
                  ? "bg-slate-900 text-white dark:bg-slate-800 dark:text-white"
                  : "text-fg-muted hover:text-fg"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center rp-card-subtle p-0.5 text-xs">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => onCategoryChange(c.id)}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                category === c.id
                  ? "bg-indigo-600 text-white"
                  : "text-fg-muted hover:text-fg"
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
          onChange={(e) => onRoleFilterChange(e.target.value)}
          aria-label="Filtrer par poste"
          className="px-2.5 py-1.5 rounded-xl bg-subtle border border-border text-xs text-fg focus:outline-none focus:border-indigo-500"
        >
          <option value="ALL">Tous les postes</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-1.5 text-fg-muted">
          <ArrowUpDown className="w-3.5 h-3.5" />
          <select
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value as SortField)}
            aria-label="Trier l'équipe"
            className="px-2.5 py-1.5 rounded-xl bg-subtle border border-border text-xs text-fg focus:outline-none focus:border-indigo-500"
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
  );
}
