import {
  buildDefaultShifts,
  DEFAULT_EMPLOYEES,
  DEFAULT_ROLES,
  DEFAULT_SETTINGS,
  STORAGE_KEY,
} from "../data/defaults";
import type { Database, Employee, Role, Settings, Shift } from "../types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function createDefaultDatabase(): Database {
  return {
    settings: DEFAULT_SETTINGS,
    roles: DEFAULT_ROLES,
    employees: DEFAULT_EMPLOYEES,
    shifts: buildDefaultShifts(),
  };
}

/**
 * Persistence layer structured for future migration to Dexie.js / IndexedDB.
 */
export function loadDatabase(): Database {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createDefaultDatabase();
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      console.error(
        "Invalid database payload in localStorage: expected an object.",
      );
      return createDefaultDatabase();
    }

    const rawSettings = isRecord(parsed.settings)
      ? (parsed.settings as Partial<Settings>)
      : {};
    const rawRoles =
      Array.isArray(parsed.roles) && parsed.roles.length > 0
        ? (parsed.roles as Role[])
        : DEFAULT_ROLES;
    const rawEmployees =
      Array.isArray(parsed.employees) && parsed.employees.length > 0
        ? (parsed.employees as Employee[])
        : DEFAULT_EMPLOYEES;
    const rawShifts = Array.isArray(parsed.shifts)
      ? (parsed.shifts as Shift[])
      : buildDefaultShifts();

    return {
      settings: { ...DEFAULT_SETTINGS, ...rawSettings },
      roles: rawRoles,
      employees: rawEmployees,
      shifts: rawShifts,
    };
  } catch (error) {
    console.error("Failed to load database from localStorage:", error);
    return createDefaultDatabase();
  }
}

export function saveDatabase(db: Database): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (error) {
    console.error("Failed to save database to localStorage:", error);
  }
}
