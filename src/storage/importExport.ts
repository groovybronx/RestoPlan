import {
  DEFAULT_ROLES,
  DEFAULT_SETTINGS,
  DEFAULT_TEMPLATE_COLOR,
} from "../data/defaults";
import type {
  Absence,
  Database,
  Employee,
  EmployeeFixedShift,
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
  ShiftTemplate,
  WeekTemplate,
} from "../types";
import { dayServiceKey } from "../utils/keys";
import {
  getActiveServicesForMode,
  getISOWeekKey,
  parseISODate,
} from "../utils/time";
import { databaseImportPayloadSchema } from "./schemas";

/** Version written in every JSON export. Bump when the payload shape changes. */
export const EXPORT_SCHEMA_VERSION = 1;

export function serializeDatabaseExport(db: Database): string {
  return JSON.stringify(
    { schemaVersion: EXPORT_SCHEMA_VERSION, ...db },
    null,
    2,
  );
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
    if (
      typeof day !== "number" ||
      !Number.isInteger(day) ||
      day < 0 ||
      day > 6
    ) {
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

function formatZodError(
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>,
): string {
  const first = issues[0];
  if (!first) return "Format JSON invalide.";
  const path = first.path.map(String).join(".");
  return path ? `${path} : ${first.message}` : first.message;
}

export function validateDatabasePayload(raw: unknown): ParseImportOutcome {
  if (!isRecord(raw)) {
    return {
      ok: false,
      error: "Format JSON invalide : un objet racine est attendu.",
    };
  }

  // Exports predating versioning have no schemaVersion and are read as version 0.
  if (
    typeof raw.schemaVersion === "number" &&
    Number.isInteger(raw.schemaVersion) &&
    raw.schemaVersion > EXPORT_SCHEMA_VERSION
  ) {
    return {
      ok: false,
      error: `Export créé par une version plus récente de RestoPlan (schéma ${raw.schemaVersion}, supporté : ${EXPORT_SCHEMA_VERSION}). Mettez l'application à jour.`,
    };
  }

  const parsed = databaseImportPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: formatZodError(parsed.error.issues),
    };
  }

  const data = parsed.data;
  const hasRoles = data.roles !== undefined;
  const rawSettingsPatch = (data.settings ?? {}) as Partial<Settings>;
  const settingsPatch: Partial<Settings> = rawSettingsPatch.scheduleConfig
    ? {
        ...rawSettingsPatch,
        scheduleConfig: rawSettingsPatch.scheduleConfig.map((cfg) => ({
          ...cfg,
          requiredHeadcount: { ...cfg.requiredHeadcount },
        })),
      }
    : { ...rawSettingsPatch };

  const resolvedSettings: Settings = {
    ...cloneDefaultSettings(),
    ...settingsPatch,
  };

  const normalizedEmployees: Employee[] = (data.employees ?? []).map((emp) =>
    migrateLegacyEmployeeRecord(
      emp as unknown as Record<string, unknown>,
      resolvedSettings.operationMode,
    ),
  );

  const normalizedWeekTemplates: WeekTemplate[] = (
    data.weekTemplates ?? []
  ).map((t) => ({
    ...t,
    color: t.color || DEFAULT_TEMPLATE_COLOR,
    shifts: t.shifts.map((s, idx) => ({
      ...s,
      id: s.id || `${t.id}_sh_${idx}`,
    })),
  }));

  const normalizedPublishedWeekTemplates: Record<string, WeekTemplate> = {};
  for (const [wk, tpl] of Object.entries(data.publishedWeekTemplates ?? {})) {
    normalizedPublishedWeekTemplates[wk] = {
      ...tpl,
      color: tpl.color || DEFAULT_TEMPLATE_COLOR,
      shifts: tpl.shifts.map((s, idx) => ({
        ...s,
        id: s.id || `${tpl.id}_sh_${idx}`,
      })),
    };
  }

  const normalizedShifts: Shift[] = (data.shifts ?? []).map((s) => ({
    ...s,
    weekKey: s.weekKey ?? getISOWeekKey(parseISODate(s.date)),
    startTime: s.startTime ?? "",
    endTime: s.endTime ?? "",
  }));

  const database: Database = {
    settings: resolvedSettings,
    roles: hasRoles
      ? (data.roles as Role[]).map((r) => ({ ...r }))
      : cloneDefaultRoles(),
    employees: normalizedEmployees,
    shifts: normalizedShifts,
    absences: (data.absences ?? []) as Absence[],
    shiftTemplates: (data.shiftTemplates ?? []) as ShiftTemplate[],
    weekTemplates: normalizedWeekTemplates,
    weekTemplateAssignments: data.weekTemplateAssignments ?? {},
    publishedWeekTemplates: normalizedPublishedWeekTemplates,
    lockedDates: Array.from(new Set(data.lockedDates ?? [])),
    publishedWeeks: Array.from(new Set(data.publishedWeeks ?? [])),
  };

  return {
    ok: true,
    database,
    mergeHints: {
      settingsPatch,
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
