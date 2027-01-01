import {
  DEFAULT_ROLES,
  DEFAULT_SETTINGS,
  DEFAULT_TEMPLATE_COLOR,
} from "../data/defaults";
import { dayServiceKey } from "../utils/keys";
import { getActiveServicesForMode } from "../utils/time";
import type {
  Absence,
  AbsenceType,
  Database,
  Department,
  Employee,
  EmployeeFixedSchedule,
  EmployeeFixedShift,
  HalfDayConfig,
  ImportMergeHints,
  ImportMode,
  OperationMode,
  ParseImportError,
  ParseImportOutcome,
  ParseImportResult,
  Role,
  ServiceType,
  Settings,
  Shift,
  ShiftStatus,
  ShiftTemplate,
  WeekTemplate,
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

const VALID_DEPARTMENTS: ReadonlySet<string> = new Set<Department>([
  "SALLE",
  "CUISINE",
]);

const VALID_SHIFT_STATUSES: ReadonlySet<string> = new Set<ShiftStatus>([
  "WORKED",
  "REST",
  "CP",
  "AM",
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

const OPTIONAL_STRING_SETTINGS_KEYS = [
  "id",
  "restaurantName",
  "defaultMidiStart",
  "defaultMidiEnd",
  "defaultSoirStart",
  "defaultSoirEnd",
] as const satisfies ReadonlyArray<keyof Settings>;

const OPTIONAL_BOOLEAN_SETTINGS_KEYS = [
  "enableDailyRestRule",
  "enableDailyAmplitudeRule",
  "enableMealBreak",
  "requireConsecutiveRestDays",
] as const satisfies ReadonlyArray<keyof Settings>;

const OPTIONAL_NON_NEGATIVE_NUMBER_SETTINGS_KEYS = [
  { key: "minDailyRestHours", round: false },
  { key: "maxDailyAmplitudeHours", round: false },
  { key: "defaultBreakMinutes", round: true },
  { key: "minWeeklyRestDays", round: false },
] as const satisfies ReadonlyArray<{ key: keyof Settings; round: boolean }>;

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

  for (const key of OPTIONAL_STRING_SETTINGS_KEYS) {
    const val = raw[key];
    if (val !== undefined) {
      if (!isString(val)) {
        return { ok: false, error: `settings.${key} doit être une chaîne.` };
      }
      patch[key] = val;
    }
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

  for (const key of OPTIONAL_BOOLEAN_SETTINGS_KEYS) {
    const val = raw[key];
    if (val !== undefined) {
      if (!isBoolean(val)) {
        return { ok: false, error: `settings.${key} doit être un booléen.` };
      }
      patch[key] = val;
    }
  }

  for (const { key, round } of OPTIONAL_NON_NEGATIVE_NUMBER_SETTINGS_KEYS) {
    const val = raw[key];
    if (val !== undefined) {
      if (!isFiniteNumber(val) || val < 0) {
        return {
          ok: false,
          error: `settings.${key} doit être un nombre positif.`,
        };
      }
      patch[key] = round ? Math.round(val) : val;
    }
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

function isValidFixedSchedule(value: unknown): value is EmployeeFixedSchedule {
  if (!isRecord(value)) return false;
  if (!isBoolean(value.autoApplyOnAutoSchedule)) return false;
  if (!Array.isArray(value.shifts)) return false;
  return value.shifts.every((item) => {
    if (!isRecord(item)) return false;
    if (
      !isFiniteNumber(item.dayOfWeek) ||
      !Number.isInteger(item.dayOfWeek) ||
      item.dayOfWeek < 0 ||
      item.dayOfWeek > 6
    ) {
      return false;
    }
    if (!isString(item.service) || !VALID_SERVICES.has(item.service)) {
      return false;
    }
    if (!isString(item.roleId)) return false;
    if (!isString(item.department) || !VALID_DEPARTMENTS.has(item.department)) {
      return false;
    }
    if (!isTimeString(item.startTime) || !isTimeString(item.endTime)) {
      return false;
    }
    if (
      item.breakMinutes !== undefined &&
      (!isFiniteNumber(item.breakMinutes) || item.breakMinutes < 0)
    ) {
      return false;
    }
    if (item.status !== "WORKED" && item.status !== "REST") {
      return false;
    }
    return true;
  });
}

export function migrateLegacyEmployeeRecord(
  rawEmployee: Record<string, unknown>,
  operationMode: OperationMode = "COUPURE",
): Employee {
  const { fixedRestDays, ...rest } = rawEmployee;
  const employee = rest as unknown as Employee;
  if (!Array.isArray(fixedRestDays) || fixedRestDays.length === 0) {
    return employee;
  }
  const services: ServiceType[] = getActiveServicesForMode(operationMode);
  const existingShifts = employee.fixedSchedule?.shifts ?? [];
  const existingKeys = new Set(
    existingShifts.map((s) => dayServiceKey(s.dayOfWeek, s.service)),
  );
  const nextShifts: EmployeeFixedShift[] = [...existingShifts];
  for (const day of fixedRestDays) {
    if (!isFiniteNumber(day) || !Number.isInteger(day) || day < 0 || day > 6) {
      continue;
    }
    for (const srv of services) {
      const key = dayServiceKey(day, srv);
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      nextShifts.push({
        dayOfWeek: day,
        service: srv,
        roleId: employee.skills?.[0]?.roleId ?? "",
        department: "SALLE",
        startTime:
          srv === "MIDI"
            ? DEFAULT_SETTINGS.defaultMidiStart
            : DEFAULT_SETTINGS.defaultSoirStart,
        endTime:
          srv === "MIDI"
            ? DEFAULT_SETTINGS.defaultMidiEnd
            : DEFAULT_SETTINGS.defaultSoirEnd,
        status: "REST",
      });
    }
  }
  return {
    ...employee,
    fixedSchedule: {
      autoApplyOnAutoSchedule:
        employee.fixedSchedule?.autoApplyOnAutoSchedule ?? false,
      shifts: nextShifts,
    },
  };
}

function hasId(
  value: unknown,
): value is Record<string, unknown> & { id: string } {
  return isRecord(value) && isString(value.id) && value.id.trim().length > 0;
}

export function validateDatabasePayload(raw: unknown): ParseImportOutcome {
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

  const rawRoles = Array.isArray(raw.roles) ? raw.roles : [];
  if (
    rawRoles.some(
      (r) =>
        !hasId(r) ||
        !isString(r.name) ||
        !isString(r.department) ||
        (r.isManager !== undefined && !isBoolean(r.isManager)),
    )
  ) {
    return {
      ok: false,
      error:
        "Chaque rôle importé doit posséder 'id', 'name', 'department' (et 'isManager' booléen si présent).",
    };
  }

  const rawEmployees = Array.isArray(raw.employees) ? raw.employees : [];
  if (
    rawEmployees.some(
      (e) =>
        !hasId(e) ||
        !Array.isArray(e.skills) ||
        e.skills.some(
          (sk) =>
            !isRecord(sk) ||
            !isString(sk.roleId) ||
            !isFiniteNumber(sk.priority),
        ) ||
        (e.fixedRestDays !== undefined &&
          (!Array.isArray(e.fixedRestDays) ||
            e.fixedRestDays.some(
              (d) =>
                !isFiniteNumber(d) || !Number.isInteger(d) || d < 0 || d > 6,
            ))) ||
        (e.fixedSchedule !== undefined &&
          !isValidFixedSchedule(e.fixedSchedule)),
    )
  ) {
    return {
      ok: false,
      error:
        "Chaque employé importé doit posséder 'id', un tableau 'skills' valide (et 'fixedSchedule' valide si présent).",
    };
  }

  const rawShifts = Array.isArray(raw.shifts) ? raw.shifts : [];
  const validShiftStatuses = new Set(["WORKED", "REST", "CP", "AM"]);
  if (
    rawShifts.some(
      (s) =>
        !hasId(s) ||
        !isRecord(s) ||
        !isString(s.employeeId) ||
        !isString(s.roleId) ||
        !isString(s.department) ||
        !isString(s.service) ||
        !isString(s.status) ||
        !validShiftStatuses.has(s.status) ||
        !isIsoDateString(s.date) ||
        (s.startTime !== undefined && !isTimeString(s.startTime)) ||
        (s.endTime !== undefined && !isTimeString(s.endTime)) ||
        (s.breakMinutes !== undefined &&
          (!isFiniteNumber(s.breakMinutes) || s.breakMinutes < 0)) ||
        (s.isLocked !== undefined && !isBoolean(s.isLocked)),
    )
  ) {
    return {
      ok: false,
      error:
        "Chaque shift importé doit posséder 'id', 'employeeId', 'roleId', 'department', 'service', 'status', une 'date' ISO (AAAA-MM-JJ), des horaires valides (HH:MM), une pause et 'isLocked' valides si présents.",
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

  if (raw.shiftTemplates !== undefined && !Array.isArray(raw.shiftTemplates)) {
    return {
      ok: false,
      error: "Le champ 'shiftTemplates' doit être un tableau.",
    };
  }
  const rawShiftTemplates = Array.isArray(raw.shiftTemplates)
    ? raw.shiftTemplates
    : [];
  if (
    rawShiftTemplates.some(
      (t) =>
        !hasId(t) ||
        !isRecord(t) ||
        !isString(t.name) ||
        t.name.trim().length === 0 ||
        !isString(t.service) ||
        !VALID_SERVICES.has(t.service) ||
        !isTimeString(t.startTime) ||
        !isTimeString(t.endTime) ||
        (t.breakMinutes !== undefined &&
          (!isFiniteNumber(t.breakMinutes) || t.breakMinutes < 0)),
    )
  ) {
    return {
      ok: false,
      error:
        "Chaque modèle de shift doit posséder 'id', 'name', 'service' (MIDI/SOIR) et des horaires valides (HH:MM).",
    };
  }

  if (raw.weekTemplates !== undefined && !Array.isArray(raw.weekTemplates)) {
    return {
      ok: false,
      error: "Le champ 'weekTemplates' doit être un tableau.",
    };
  }
  const rawWeekTemplates = Array.isArray(raw.weekTemplates)
    ? raw.weekTemplates
    : [];
  const isValidWeekTemplateShift = (s: unknown): boolean =>
    isRecord(s) &&
    (s.id === undefined || isString(s.id)) &&
    isFiniteNumber(s.dayOfWeek) &&
    Number.isInteger(s.dayOfWeek) &&
    s.dayOfWeek >= 0 &&
    s.dayOfWeek <= 6 &&
    isString(s.service) &&
    VALID_SERVICES.has(s.service) &&
    (s.employeeId === undefined || isString(s.employeeId)) &&
    isString(s.roleId) &&
    isString(s.department) &&
    VALID_DEPARTMENTS.has(s.department) &&
    isTimeString(s.startTime) &&
    isTimeString(s.endTime) &&
    isString(s.status) &&
    VALID_SHIFT_STATUSES.has(s.status) &&
    (s.breakMinutes === undefined ||
      (isFiniteNumber(s.breakMinutes) && s.breakMinutes >= 0));

  const isValidOpenSlots = (value: unknown): boolean =>
    value === undefined ||
    (isRecord(value) &&
      Object.values(value).every((v) => typeof v === "boolean"));

  const isValidWeekTemplate = (t: unknown): t is WeekTemplate =>
    hasId(t) &&
    isRecord(t) &&
    isString(t.name) &&
    t.name.trim().length > 0 &&
    (t.description === undefined || isString(t.description)) &&
    (t.color === undefined || isString(t.color)) &&
    (t.isDefault === undefined || typeof t.isDefault === "boolean") &&
    isValidOpenSlots(t.openSlots) &&
    isString(t.createdAt) &&
    Array.isArray(t.shifts) &&
    t.shifts.every(isValidWeekTemplateShift);

  if (rawWeekTemplates.some((t) => !isValidWeekTemplate(t))) {
    return {
      ok: false,
      error:
        "Chaque modèle de semaine doit posséder 'id', 'name', 'createdAt' et une liste de créneaux valides.",
    };
  }

  const normalizedWeekTemplates: WeekTemplate[] = (
    rawWeekTemplates as WeekTemplate[]
  ).map((t) => ({
    ...t,
    color: t.color || DEFAULT_TEMPLATE_COLOR,
    shifts: t.shifts.map((s, idx) => ({
      ...s,
      id: s.id || `${t.id}_sh_${idx}`,
    })),
  }));

  if (
    raw.weekTemplateAssignments !== undefined &&
    (!isRecord(raw.weekTemplateAssignments) ||
      !Object.values(raw.weekTemplateAssignments).every((v) => isString(v)))
  ) {
    return {
      ok: false,
      error:
        "Le champ 'weekTemplateAssignments' doit être un dictionnaire semaine -> modèle.",
    };
  }
  const rawWeekTemplateAssignments = isRecord(raw.weekTemplateAssignments)
    ? (raw.weekTemplateAssignments as Record<string, string>)
    : {};

  if (
    raw.publishedWeekTemplates !== undefined &&
    (!isRecord(raw.publishedWeekTemplates) ||
      !Object.values(raw.publishedWeekTemplates).every((v) =>
        isValidWeekTemplate(v),
      ))
  ) {
    return {
      ok: false,
      error:
        "Le champ 'publishedWeekTemplates' doit être un dictionnaire semaine -> modèle valide.",
    };
  }
  const rawPublishedWeekTemplates = isRecord(raw.publishedWeekTemplates)
    ? (raw.publishedWeekTemplates as Record<string, WeekTemplate>)
    : {};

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

  const resolvedSettings = { ...cloneDefaultSettings(), ...rawSettings };
  const normalizedEmployees: Employee[] = (
    rawEmployees as Record<string, unknown>[]
  ).map((emp) =>
    migrateLegacyEmployeeRecord(emp, resolvedSettings.operationMode),
  );

  const database: Database = {
    settings: resolvedSettings,
    roles: hasRoles
      ? (rawRoles as Role[]).map((r) => ({ ...r }))
      : cloneDefaultRoles(),
    employees: normalizedEmployees,
    shifts: rawShifts as Shift[],
    absences: rawAbsences as Absence[],
    shiftTemplates: rawShiftTemplates as ShiftTemplate[],
    weekTemplates: normalizedWeekTemplates,
    weekTemplateAssignments: rawWeekTemplateAssignments,
    publishedWeekTemplates: rawPublishedWeekTemplates,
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

  const mergedWeekTemplatesRaw = mergeById(
    current.weekTemplates ?? [],
    incoming.weekTemplates ?? [],
  );
  // Ensure at most one default template after merge (prefer existing default).
  const currentDefaultId = (current.weekTemplates ?? []).find(
    (t) => t.isDefault,
  )?.id;
  const preferredDefaultId =
    currentDefaultId ??
    mergedWeekTemplatesRaw.find((t) => t.isDefault)?.id ??
    null;
  const mergedWeekTemplates = mergedWeekTemplatesRaw.map((t) => ({
    ...t,
    isDefault: preferredDefaultId !== null && t.id === preferredDefaultId,
  }));

  return {
    settings: mergedSettings,
    roles: mergedRoles,
    employees: mergeById(current.employees, incoming.employees),
    shifts: mergeById(current.shifts, incoming.shifts),
    absences: mergeById(current.absences, incoming.absences),
    shiftTemplates: mergeById(
      current.shiftTemplates ?? [],
      incoming.shiftTemplates ?? [],
    ),
    weekTemplates: mergedWeekTemplates,
    weekTemplateAssignments: {
      ...(current.weekTemplateAssignments ?? {}),
      ...(incoming.weekTemplateAssignments ?? {}),
    },
    publishedWeekTemplates: {
      ...(current.publishedWeekTemplates ?? {}),
      ...(incoming.publishedWeekTemplates ?? {}),
    },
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
