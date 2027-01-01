import type { ServiceType } from "../types";

export function dayServiceKey(dayOfWeek: number, service: ServiceType): string {
  return `${dayOfWeek}|${service}`;
}

export function employeeSlotKey(
  employeeId: string,
  dateOrDay: string | number,
  service: ServiceType,
): string {
  return `${employeeId}|${dateOrDay}|${service}`;
}

export function roleSlotKey(
  dateOrDay: string | number,
  service: ServiceType,
  roleId: string,
): string {
  return `${dateOrDay}|${service}|${roleId}`;
}

export function employeeDateKey(employeeId: string, dateIso: string): string {
  return `${employeeId}|${dateIso}`;
}

export function dateServiceKey(dateIso: string, service: ServiceType): string {
  return `${dateIso}|${service}`;
}
