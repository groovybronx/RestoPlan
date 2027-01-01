import type { Department, EmployeeStatus } from "../types";

export const DEPARTMENT_LABELS: Record<Department, string> = {
  SALLE: "Salle",
  CUISINE: "Cuisine",
};

export const EMPLOYEE_STATUS_LABELS: Record<EmployeeStatus, string> = {
  CONTRACT: "Contrat",
  EXTRA: "Extra",
};

export function formatDepartmentLabel(department: Department): string {
  return DEPARTMENT_LABELS[department];
}

export function formatEmployeeStatusLabel(status: EmployeeStatus): string {
  return EMPLOYEE_STATUS_LABELS[status];
}

export function getEmployeeIdPrefix(status: EmployeeStatus): "ext" | "emp" {
  return status === "EXTRA" ? "ext" : "emp";
}
