import { DEFAULT_ROLES, DEFAULT_SETTINGS } from "../data/defaults";
import type {
  Absence,
  AbsenceType,
  Database,
  Employee,
  ImportMode,
  RecurringUnavailability,
  Role,
  Settings,
  Shift,
} from "../types";

const VALID_ABSENCE_TYPES: ReadonlySet<string> = new Set<AbsenceType>([
  "CONGE_PAYE",
  "MALADIE",
  "REPOS_EXC",
]);

/** Version written in every JSON export. Bump when the payload shape changes. */
export const EXPORT_SCHEMA_VERSION = 1;

export function serializeDatabaseExport(db: Database): string {
  return JSON.stringify(
    { schemaVersion: EXPORT_SCHEMA_VERSION, ...db },
    null,
    2,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function hasId(
  value: unknown,
): value is Record<string, unknown> & { id: string } {
  return isRecord(value) && isString(value.id) && value.id.trim().length > 0;
}

/**
 * Tracks which optional sections were actually provided by the imported file,
 * so merge mode does not overwrite customized settings or roles with defaults.
 */
export interface ImportMergeHints {
  settingsPatch: Partial<Settings>;
  hasRoles: boolean;
}

export interface ParseImportResult {
  ok: true;
  database: Database;
  mergeHints: ImportMergeHints;
  counts: {
    roles: number;
    employees: number;
    shifts: number;
    absences: number;
    unavailabilities: number;
  };
}

export interface ParseImportError {
  ok: false;
  error: string;
}

export function validateDatabasePayload(
  raw: unknown,
): ParseImportResult | ParseImportError {
  if (!isRecord(raw)) {
    return {
      ok: false,
      error: "Format JSON invalide : un objet racine est attendu.",
    };
  }

  // Exports predating versioning have no schemaVersion and are read as version 0.
  if (raw.schemaVersion !== undefined) {
    if (
      typeof raw.schemaVersion !== "number" ||
      !Number.isInteger(raw.schemaVersion) ||
      raw.schemaVersion < 1
    ) {
      return {
        ok: false,
        error: "Le champ 'schemaVersion' doit être un entier positif.",
      };
    }
    if (raw.schemaVersion > EXPORT_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `Export créé par une version plus récente de RestoPlan (schéma ${raw.schemaVersion}, supporté : ${EXPORT_SCHEMA_VERSION}). Mettez l'application à jour.`,
      };
    }
  }

  if (raw.roles !== undefined && !Array.isArray(raw.roles)) {
    return { ok: false, error: "Le champ 'roles' doit être un tableau." };
  }
  if (raw.employees !== undefined && !Array.isArray(raw.employees)) {
    return { ok: false, error: "Le champ 'employees' doit être un tableau." };
  }
  if (raw.shifts !== undefined && !Array.isArray(raw.shifts)) {
    return { ok: false, error: "Le champ 'shifts' doit être un tableau." };
  }
  if (raw.absences !== undefined && !Array.isArray(raw.absences)) {
    return { ok: false, error: "Le champ 'absences' doit être un tableau." };
  }
  if (
    raw.unavailabilities !== undefined &&
    !Array.isArray(raw.unavailabilities)
  ) {
    return {
      ok: false,
      error: "Le champ 'unavailabilities' doit être un tableau.",
    };
  }

  const rawRoles = Array.isArray(raw.roles) ? raw.roles : [];
  if (rawRoles.some((r) => !hasId(r))) {
    return {
      ok: false,
      error: "Chaque rôle importé doit posséder un identifiant 'id'.",
    };
  }

  const rawEmployees = Array.isArray(raw.employees) ? raw.employees : [];
  if (rawEmployees.some((e) => !hasId(e))) {
    return {
      ok: false,
      error: "Chaque employé importé doit posséder un identifiant 'id'.",
    };
  }

  const rawShifts = Array.isArray(raw.shifts) ? raw.shifts : [];
  if (rawShifts.some((s) => !hasId(s) || !isRecord(s) || !isString(s.date))) {
    return {
      ok: false,
      error: "Chaque shift importé doit posséder 'id' et 'date'.",
    };
  }

  const rawAbsences = Array.isArray(raw.absences) ? raw.absences : [];
  if (
    rawAbsences.some(
      (a) =>
        !hasId(a) ||
        !isRecord(a) ||
        !isString(a.employeeId) ||
        !isString(a.startDate) ||
        !isString(a.endDate) ||
        !isString(a.type) ||
        !VALID_ABSENCE_TYPES.has(a.type),
    )
  ) {
    return {
      ok: false,
      error:
        "Chaque absence importée doit posséder 'id', 'employeeId', 'startDate', 'endDate' et un 'type' valide (CONGE_PAYE, MALADIE ou REPOS_EXC).",
    };
  }

  const rawUnavailabilities = Array.isArray(raw.unavailabilities)
    ? raw.unavailabilities
    : [];
  if (
    rawUnavailabilities.some(
      (u) => !hasId(u) || !isRecord(u) || !isString(u.employeeId),
    )
  ) {
    return {
      ok: false,
      error:
        "Chaque indisponibilité importée doit posséder 'id' et 'employeeId'.",
    };
  }

  const rawSettings = isRecord(raw.settings)
    ? (raw.settings as Partial<Settings>)
    : {};
  const hasRoles = Array.isArray(raw.roles);

  const database: Database = {
    settings: { ...DEFAULT_SETTINGS, ...rawSettings },
    roles: hasRoles ? (rawRoles as Role[]) : DEFAULT_ROLES.map((role) => ({ ...role })),
    employees: rawEmployees as Employee[],
    shifts: rawShifts as Shift[],
    absences: rawAbsences as Absence[],
    unavailabilities: rawUnavailabilities as RecurringUnavailability[],
  };

  return {
    ok: true,
    database,
    mergeHints: {
      settingsPatch: rawSettings,
      hasRoles,
    },
    counts: {
      roles: hasRoles ? database.roles.length : 0,
      employees: database.employees.length,
      shifts: database.shifts.length,
      absences: database.absences.length,
      unavailabilities: database.unavailabilities.length,
    },
  };
}

export function parseImportJsonText(
  jsonText: string,
): ParseImportResult | ParseImportError {
  try {
    const parsed: unknown = JSON.parse(jsonText);
    return validateDatabasePayload(parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : "JSON mal formé.";
    return { ok: false, error: `Impossible de lire le JSON : ${message}` };
  }
}

function mergeById<T extends { id: string }>(
  existing: T[],
  incoming: T[],
): T[] {
  const map = new Map<string, T>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const item of incoming) {
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

export function applyDatabaseImport(
  current: Database,
  incoming: Database,
  mode: ImportMode,
  mergeHints?: ImportMergeHints,
): Database {
  if (mode === "replace") {
    return incoming;
  }

  const mergedSettings = mergeHints
    ? { ...current.settings, ...mergeHints.settingsPatch }
    : { ...current.settings, ...incoming.settings };
  const mergedRoles =
    mergeHints && !mergeHints.hasRoles
      ? current.roles
      : mergeById(current.roles, incoming.roles);

  return {
    settings: mergedSettings,
    roles: mergedRoles,
    employees: mergeById(current.employees, incoming.employees),
    shifts: mergeById(current.shifts, incoming.shifts),
    absences: mergeById(current.absences, incoming.absences),
    unavailabilities: mergeById(
      current.unavailabilities,
      incoming.unavailabilities,
    ),
  };
}
