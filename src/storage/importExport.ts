import { DEFAULT_ROLES, DEFAULT_SETTINGS } from "../data/defaults";
import type {
  Absence,
  AbsenceType,
  Database,
  Employee,
  HalfDayConfig,
  ImportMode,
  OperationMode,
  RecurringUnavailability,
  Role,
  ServiceType,
  Settings,
  Shift,
} from "../types";

const VALID_ABSENCE_TYPES: ReadonlySet<string> = new Set<AbsenceType>([
  "CONGE_PAYE",
  "MALADIE",
  "REPOS_EXC",
]);

const VALID_OPERATION_MODES: ReadonlySet<string> = new Set<OperationMode>([
  "COUPURE",
  "CONTINU",
  "MIXTE",
]);

const VALID_SERVICES: ReadonlySet<string> = new Set<ServiceType>([
  "MIDI",
  "SOIR",
]);

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function cloneDefaultRoles(): Role[] {
  return DEFAULT_ROLES.map((r) => ({ ...r }));
}

function cloneDefaultSettings(): Settings {
  return {
    ...DEFAULT_SETTINGS,
    scheduleConfig: DEFAULT_SETTINGS.scheduleConfig.map((cfg) => ({
      ...cfg,
      requiredHeadcount: { ...cfg.requiredHeadcount },
    })),
  };
}

function validateHalfDayConfig(value: unknown): value is HalfDayConfig {
  if (!isRecord(value)) return false;
  if (
    !isFiniteNumber(value.dayOfWeek) ||
    !Number.isInteger(value.dayOfWeek) ||
    value.dayOfWeek < 0 ||
    value.dayOfWeek > 6
  ) {
    return false;
  }
  if (!isString(value.service) || !VALID_SERVICES.has(value.service)) {
    return false;
  }
  if (!isBoolean(value.isOpen)) return false;
  if (!isString(value.startTime) || !isString(value.endTime)) return false;
  if (!isRecord(value.requiredHeadcount)) return false;
  for (const count of Object.values(value.requiredHeadcount)) {
    if (!isFiniteNumber(count) || count < 0) return false;
  }
  return true;
}

function validateSettingsPatch(
  raw: unknown,
): { ok: true; patch: Partial<Settings> } | ParseImportError {
  if (raw === undefined) {
    return { ok: true, patch: {} };
  }
  if (!isRecord(raw)) {
    return { ok: false, error: "Le champ 'settings' doit être un objet." };
  }

  const patch: Partial<Settings> = {};

  if (raw.id !== undefined) {
    if (!isString(raw.id)) {
      return { ok: false, error: "settings.id doit être une chaîne." };
    }
    patch.id = raw.id;
  }
  if (raw.restaurantName !== undefined) {
    if (!isString(raw.restaurantName)) {
      return {
        ok: false,
        error: "settings.restaurantName doit être une chaîne.",
      };
    }
    patch.restaurantName = raw.restaurantName;
  }
  if (raw.operationMode !== undefined) {
    if (
      !isString(raw.operationMode) ||
      !VALID_OPERATION_MODES.has(raw.operationMode)
    ) {
      return {
        ok: false,
        error: "settings.operationMode doit être COUPURE, CONTINU ou MIXTE.",
      };
    }
    patch.operationMode = raw.operationMode as OperationMode;
  }
  if (raw.enableDailyRestRule !== undefined) {
    if (!isBoolean(raw.enableDailyRestRule)) {
      return {
        ok: false,
        error: "settings.enableDailyRestRule doit être un booléen.",
      };
    }
    patch.enableDailyRestRule = raw.enableDailyRestRule;
  }
  if (raw.minDailyRestHours !== undefined) {
    if (!isFiniteNumber(raw.minDailyRestHours) || raw.minDailyRestHours < 0) {
      return {
        ok: false,
        error: "settings.minDailyRestHours doit être un nombre positif.",
      };
    }
    patch.minDailyRestHours = raw.minDailyRestHours;
  }
  if (raw.minWeeklyRestDays !== undefined) {
    if (!isFiniteNumber(raw.minWeeklyRestDays) || raw.minWeeklyRestDays < 0) {
      return {
        ok: false,
        error: "settings.minWeeklyRestDays doit être un nombre positif.",
      };
    }
    patch.minWeeklyRestDays = raw.minWeeklyRestDays;
  }
  if (raw.requireConsecutiveRestDays !== undefined) {
    if (!isBoolean(raw.requireConsecutiveRestDays)) {
      return {
        ok: false,
        error: "settings.requireConsecutiveRestDays doit être un booléen.",
      };
    }
    patch.requireConsecutiveRestDays = raw.requireConsecutiveRestDays;
  }
  if (raw.defaultMidiStart !== undefined) {
    if (!isString(raw.defaultMidiStart)) {
      return {
        ok: false,
        error: "settings.defaultMidiStart doit être une chaîne.",
      };
    }
    patch.defaultMidiStart = raw.defaultMidiStart;
  }
  if (raw.defaultMidiEnd !== undefined) {
    if (!isString(raw.defaultMidiEnd)) {
      return {
        ok: false,
        error: "settings.defaultMidiEnd doit être une chaîne.",
      };
    }
    patch.defaultMidiEnd = raw.defaultMidiEnd;
  }
  if (raw.defaultSoirStart !== undefined) {
    if (!isString(raw.defaultSoirStart)) {
      return {
        ok: false,
        error: "settings.defaultSoirStart doit être une chaîne.",
      };
    }
    patch.defaultSoirStart = raw.defaultSoirStart;
  }
  if (raw.defaultSoirEnd !== undefined) {
    if (!isString(raw.defaultSoirEnd)) {
      return {
        ok: false,
        error: "settings.defaultSoirEnd doit être une chaîne.",
      };
    }
    patch.defaultSoirEnd = raw.defaultSoirEnd;
  }
  if (raw.scheduleConfig !== undefined) {
    if (
      !Array.isArray(raw.scheduleConfig) ||
      !raw.scheduleConfig.every(validateHalfDayConfig)
    ) {
      return {
        ok: false,
        error:
          "settings.scheduleConfig doit être un tableau de créneaux horaires valides.",
      };
    }
    patch.scheduleConfig = raw.scheduleConfig.map((cfg) => ({
      ...cfg,
      requiredHeadcount: { ...cfg.requiredHeadcount },
    }));
  }

  return { ok: true, patch };
}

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

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function isIsoDateString(value: unknown): value is string {
  return typeof value === "string" && ISO_DATE_RE.test(value);
}

function isTimeString(value: unknown): value is string {
  return typeof value === "string" && HHMM_RE.test(value);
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
  if (
    rawShifts.some(
      (s) =>
        !hasId(s) ||
        !isRecord(s) ||
        !isIsoDateString(s.date) ||
        (s.startTime !== undefined && !isTimeString(s.startTime)) ||
        (s.endTime !== undefined && !isTimeString(s.endTime)),
    )
  ) {
    return {
      ok: false,
      error:
        "Chaque shift importé doit posséder 'id', une 'date' ISO (AAAA-MM-JJ) et des horaires valides (HH:MM).",
    };
  }

  const rawAbsences = Array.isArray(raw.absences) ? raw.absences : [];
  if (
    rawAbsences.some(
      (a) =>
        !hasId(a) ||
        !isRecord(a) ||
        !isString(a.employeeId) ||
        !isIsoDateString(a.startDate) ||
        !isIsoDateString(a.endDate) ||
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

  const settingsResult = validateSettingsPatch(raw.settings);
  if (!settingsResult.ok) {
    return settingsResult;
  }
  const rawSettings = settingsResult.patch;
  const hasRoles = raw.roles !== undefined;

  const rawLockedDates = Array.isArray(raw.lockedDates) ? raw.lockedDates : [];
  if (rawLockedDates.some((d) => !isIsoDateString(d))) {
    return {
      ok: false,
      error: "lockedDates doit être une liste de dates ISO (AAAA-MM-JJ).",
    };
  }

  const rawPublishedWeeks = Array.isArray(raw.publishedWeeks)
    ? raw.publishedWeeks
    : [];
  if (rawPublishedWeeks.some((w) => !isString(w))) {
    return {
      ok: false,
      error: "publishedWeeks doit être une liste de clés de semaines.",
    };
  }

  const database: Database = {
    settings: { ...cloneDefaultSettings(), ...rawSettings },
    roles: hasRoles
      ? (rawRoles as Role[]).map((r) => ({ ...r }))
      : cloneDefaultRoles(),
    employees: rawEmployees as Employee[],
    shifts: rawShifts as Shift[],
    absences: rawAbsences as Absence[],
    unavailabilities: rawUnavailabilities as RecurringUnavailability[],
    lockedDates: Array.from(new Set(rawLockedDates as string[])),
    publishedWeeks: Array.from(new Set(rawPublishedWeeks as string[])),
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
    lockedDates: Array.from(
      new Set([
        ...(current.lockedDates ?? []),
        ...(incoming.lockedDates ?? []),
      ]),
    ),
    publishedWeeks: Array.from(
      new Set([
        ...(current.publishedWeeks ?? []),
        ...(incoming.publishedWeeks ?? []),
      ]),
    ),
  };
}
