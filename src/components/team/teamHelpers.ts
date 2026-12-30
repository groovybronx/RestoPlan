import type { Employee, EmployeeStatus, Role, RolesMap } from "../../types";
import { formatHours } from "../../utils/time";

export type TeamFilter = "ALL" | EmployeeStatus;
export type CategoryFilter = "ALL" | "SALLE" | "CUISINE" | "MANAGERS";
export type ViewMode = "cards" | "table";
export type SortField = "name" | "role" | "sector" | "hours" | "delta";

export interface FilterAndSortOptions {
  filter: TeamFilter;
  category: CategoryFilter;
  roleFilter: string;
  search: string;
  sortBy: SortField;
  rolesMap: RolesMap;
  employeeHours: Record<string, number>;
  weekFactor?: number;
}

export function getEmployeePrimaryRole(
  emp: Employee,
  rolesMap: RolesMap,
): Role | undefined {
  const sorted = [...emp.skills].sort((a, b) => a.priority - b.priority);
  return sorted[0] ? rolesMap[sorted[0].roleId] : undefined;
}

export function isEmployeeManager(emp: Employee, rolesMap: RolesMap): boolean {
  return emp.skills.some((sk) => Boolean(rolesMap[sk.roleId]?.isManager));
}

export function getPeriodContractHours(
  emp: Employee,
  weekFactor = 1,
): number | null {
  if (emp.status !== "CONTRACT" || !emp.weeklyContractHours) return null;
  return Math.round(emp.weeklyContractHours * weekFactor * 10) / 10;
}

export function getContractDelta(
  emp: Employee,
  planned: number,
  weekFactor = 1,
): number | null {
  const contractHours = getPeriodContractHours(emp, weekFactor);
  if (contractHours === null) return null;
  return Math.round((planned - contractHours) * 100) / 100;
}

export function formatSignedHours(delta: number): string {
  if (delta > 0) return `+${formatHours(delta)}`;
  if (delta < 0) return `-${formatHours(Math.abs(delta))}`;
  return "0h";
}

export function filterAndSortEmployees(
  employees: Employee[],
  options: FilterAndSortOptions,
): Employee[] {
  const {
    filter,
    category,
    roleFilter,
    search,
    sortBy,
    rolesMap,
    employeeHours,
    weekFactor = 1,
  } = options;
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
        const aDelta = getContractDelta(a, aPlanned, weekFactor) ?? Infinity;
        const bDelta = getContractDelta(b, bPlanned, weekFactor) ?? Infinity;
        return aDelta - bDelta;
      }
      case "name":
      default:
        return `${a.firstName} ${a.lastName}`.localeCompare(
          `${b.firstName} ${b.lastName}`,
        );
    }
  });
}
