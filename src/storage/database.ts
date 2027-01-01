import Dexie, { type Table } from "dexie";
import {
  createEmptyDatabase,
  DEFAULT_SETTINGS,
  DEFAULT_TEMPLATE_COLOR,
  STORAGE_KEY,
} from "../data/defaults";
import type {
  Absence,
  Database,
  DatabaseSnapshot,
  Employee,
  Role,
  Settings,
  Shift,
  ShiftTemplate,
  WeekTemplate,
} from "../types";
import { generateId } from "../utils/time";
import {
  migrateLegacyEmployeeRecord,
  validateDatabasePayload,
} from "./importExport";
import type { StorageAdapter } from "./storageAdapter";

const MAX_SNAPSHOTS = 15;
const DEXIE_DB_NAME = "restoplan_indexeddb";

interface MetaEntry {
  key: string;
  value: string;
}

class RestoPlanDexie extends Dexie {
  settings!: Table<Settings, string>;
  roles!: Table<Role, string>;
  employees!: Table<Employee, string>;
  shifts!: Table<Shift, string>;
  absences!: Table<Absence, string>;
  shiftTemplates!: Table<ShiftTemplate, string>;
  weekTemplates!: Table<WeekTemplate, string>;
  snapshots!: Table<DatabaseSnapshot, string>;
  meta!: Table<MetaEntry, string>;

  constructor() {
    super(DEXIE_DB_NAME);
    this.version(1).stores({
      settings: "id",
      roles: "id, department, sortOrder",
      employees: "id, status, active",
      shifts: "id, weekKey, date, employeeId, roleId, [employeeId+date]",
      absences: "id, employeeId, startDate, endDate, type",
      unavailabilities: "id, employeeId, dayOfWeek, service",
      snapshots: "id, createdAt",
      meta: "key",
    });
    this.version(2).stores({
      settings: "id",
      roles: "id, department, sortOrder",
      employees: "id, status, active",
      shifts: "id, weekKey, date, employeeId, roleId, [employeeId+date]",
      absences: "id, employeeId, startDate, endDate, type",
      unavailabilities: "id, employeeId, dayOfWeek, service",
      shiftTemplates: "id, name, service, roleId",
      snapshots: "id, createdAt",
      meta: "key",
    });
    this.version(3).stores({
      settings: "id",
      roles: "id, department, sortOrder",
      employees: "id, status, active",
      shifts: "id, weekKey, date, employeeId, roleId, [employeeId+date]",
      absences: "id, employeeId, startDate, endDate, type",
      unavailabilities: null,
      shiftTemplates: "id, name, service, roleId",
      snapshots: "id, createdAt",
      meta: "key",
    });
    this.version(4).stores({
      settings: "id",
      roles: "id, department, sortOrder",
      employees: "id, status, active",
      shifts: "id, weekKey, date, employeeId, roleId, [employeeId+date]",
      absences: "id, employeeId, startDate, endDate, type",
      shiftTemplates: "id, name, service, roleId",
      weekTemplates: "id, name, createdAt",
      snapshots: "id, createdAt",
      meta: "key",
    });
  }
}

export const restoPlanDexie = new RestoPlanDexie();

export const ONBOARDING_META_KEY = "onboarding_completed";
const LOCKED_DATES_META_KEY = "locked_dates";
const PUBLISHED_WEEKS_META_KEY = "published_weeks";
const WEEK_TEMPLATE_ASSIGNMENTS_META_KEY = "week_template_assignments";
const PUBLISHED_WEEK_TEMPLATES_META_KEY = "published_week_templates";

function parseJsonMeta<T>(
  raw: string | undefined,
  fallback: T,
  guard: (parsed: unknown) => parsed is T,
  label: string,
): { values: T; corrupted: boolean } {
  if (!raw) return { values: fallback, corrupted: false };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (guard(parsed)) {
      return { values: parsed, corrupted: false };
    }
    return { values: fallback, corrupted: true };
  } catch (error) {
    console.error(`Invalid ${label} in IndexedDB meta table:`, error);
    return { values: fallback, corrupted: true };
  }
}

function isStringArray(v: unknown): v is string[] {
  return (
    Array.isArray(v) &&
    v.every((item): item is string => typeof item === "string")
  );
}

function isStringRecord(v: unknown): v is Record<string, string> {
  return (
    typeof v === "object" &&
    v !== null &&
    !Array.isArray(v) &&
    Object.values(v).every((item) => typeof item === "string")
  );
}

export function isPublishedTemplatesRecord(
  v: unknown,
): v is Record<string, WeekTemplate> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  return Object.values(v).every((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return false;
    }
    const rec = item as Record<string, unknown>;
    return (
      typeof rec.id === "string" &&
      typeof rec.name === "string" &&
      typeof rec.createdAt === "string" &&
      typeof rec.color === "string" &&
      typeof rec.isDefault === "boolean" &&
      Array.isArray(rec.shifts)
    );
  });
}

function parseStringArrayMeta(raw: string | undefined): {
  values: string[];
  corrupted: boolean;
} {
  return parseJsonMeta(raw, [], isStringArray, "string array");
}

function parseStringRecordMeta(raw: string | undefined): {
  values: Record<string, string>;
  corrupted: boolean;
} {
  return parseJsonMeta(raw, {}, isStringRecord, "string record");
}

function parsePublishedTemplatesMeta(raw: string | undefined): {
  values: Record<string, WeekTemplate>;
  corrupted: boolean;
} {
  return parseJsonMeta(
    raw,
    {},
    isPublishedTemplatesRecord,
    "published templates",
  );
}

function normalizeStoredWeekTemplate(tpl: WeekTemplate): WeekTemplate {
  return {
    ...tpl,
    color: tpl.color || DEFAULT_TEMPLATE_COLOR,
    shifts: tpl.shifts.map((s) => ({
      ...s,
      id: s.id || generateId("wtsh"),
    })),
  };
}

export async function isOnboardingCompleted(): Promise<boolean> {
  const entry = await restoPlanDexie.meta.get(ONBOARDING_META_KEY);
  return entry?.value === "true";
}

export async function setOnboardingCompleted(
  completed: boolean,
): Promise<void> {
  if (completed) {
    await restoPlanDexie.meta.put({
      key: ONBOARDING_META_KEY,
      value: "true",
    });
  } else {
    await restoPlanDexie.meta.delete(ONBOARDING_META_KEY);
  }
}

type LegacyReadResult =
  | { status: "absent" }
  | { status: "ok"; database: Database }
  | { status: "invalid"; detail: string };

function readLegacyLocalStorage(): LegacyReadResult {
  if (typeof localStorage === "undefined") return { status: "absent" };
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return { status: "absent" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    console.error("Legacy localStorage payload is not valid JSON:", error);
    return { status: "invalid", detail: "JSON illisible" };
  }
  const result = validateDatabasePayload(parsed);
  if (!result.ok) {
    console.error("Legacy localStorage payload invalid:", result.error);
    return { status: "invalid", detail: result.error };
  }
  return { status: "ok", database: result.database };
}

export interface LoadDatabaseResult {
  database: Database;
  needsOnboarding: boolean;
  /** True when in-memory legacy migration ran and should be persisted. */
  migrated?: boolean;
  /** Non-fatal problem the user must be told about (e.g. unreadable legacy data). */
  warning?: string;
}

export async function loadDatabaseAsync(): Promise<LoadDatabaseResult> {
  const [
    settingsArr,
    roles,
    employees,
    shifts,
    absences,
    shiftTemplates,
    weekTemplates,
    onboardingDone,
    lockedDatesMeta,
    publishedWeeksMeta,
    assignmentsMeta,
    publishedTemplatesMeta,
  ] = await Promise.all([
    restoPlanDexie.settings.toArray(),
    restoPlanDexie.roles.toArray(),
    restoPlanDexie.employees.toArray(),
    restoPlanDexie.shifts.toArray(),
    restoPlanDexie.absences.toArray(),
    restoPlanDexie.shiftTemplates.toArray(),
    restoPlanDexie.weekTemplates.toArray(),
    isOnboardingCompleted(),
    restoPlanDexie.meta.get(LOCKED_DATES_META_KEY),
    restoPlanDexie.meta.get(PUBLISHED_WEEKS_META_KEY),
    restoPlanDexie.meta.get(WEEK_TEMPLATE_ASSIGNMENTS_META_KEY),
    restoPlanDexie.meta.get(PUBLISHED_WEEK_TEMPLATES_META_KEY),
  ]);

  if (
    settingsArr.length > 0 &&
    roles.length > 0 &&
    (onboardingDone || employees.length > 0)
  ) {
    if (!onboardingDone) {
      await setOnboardingCompleted(true);
    }
    const lockedMeta = parseStringArrayMeta(lockedDatesMeta?.value);
    const publishedMeta = parseStringArrayMeta(publishedWeeksMeta?.value);
    const assignmentsParsed = parseStringRecordMeta(assignmentsMeta?.value);
    const publishedTemplatesParsed = parsePublishedTemplatesMeta(
      publishedTemplatesMeta?.value,
    );
    const corruptedFields: string[] = [];
    if (lockedMeta.corrupted) corruptedFields.push("jours verrouillés");
    if (publishedMeta.corrupted) corruptedFields.push("semaines publiées");
    if (assignmentsParsed.corrupted) {
      corruptedFields.push("attributions de modèles");
    }
    if (publishedTemplatesParsed.corrupted) {
      corruptedFields.push("modèles publiés");
    }
    const loadedSettings = { ...DEFAULT_SETTINGS, ...settingsArr[0] };
    const hadLegacyEmployees = employees.some((emp) =>
      Object.prototype.hasOwnProperty.call(emp, "fixedRestDays"),
    );
    const migratedEmployees = employees.map((emp) =>
      migrateLegacyEmployeeRecord(
        emp as unknown as Record<string, unknown>,
        loadedSettings.operationMode,
      ),
    );
    return {
      database: {
        settings: loadedSettings,
        roles: roles.sort((a, b) => a.sortOrder - b.sortOrder),
        employees: migratedEmployees,
        shifts,
        absences,
        shiftTemplates,
        weekTemplates: weekTemplates
          .map(normalizeStoredWeekTemplate)
          .sort((a, b) => {
            if (a.isDefault && !b.isDefault) return -1;
            if (!a.isDefault && b.isDefault) return 1;
            return b.createdAt.localeCompare(a.createdAt);
          }),
        weekTemplateAssignments: assignmentsParsed.values,
        publishedWeekTemplates: publishedTemplatesParsed.values,
        lockedDates: lockedMeta.values,
        publishedWeeks: publishedMeta.values,
      },
      needsOnboarding: false,
      migrated: hadLegacyEmployees,
      warning:
        corruptedFields.length > 0
          ? `Métadonnées locales illisibles (${corruptedFields.join(", ")}). Valeurs réinitialisées par sécurité.`
          : undefined,
    };
  }

  // First boot on IndexedDB: migrate from localStorage if present
  const legacy = readLegacyLocalStorage();
  if (legacy.status === "ok") {
    await saveDatabaseAsync(legacy.database);
    await setOnboardingCompleted(true);
    await createSnapshot(
      legacy.database,
      "Migration automatique depuis localStorage",
    );
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.warn("Unable to remove legacy localStorage key:", error);
    }
    return { database: legacy.database, needsOnboarding: false };
  }

  return {
    database: createEmptyDatabase(),
    needsOnboarding: true,
    warning:
      legacy.status === "invalid"
        ? `Anciennes données localStorage illisibles (${legacy.detail}). Elles n'ont pas été importées ni supprimées.`
        : undefined,
  };
}

function getActiveTables() {
  return [
    restoPlanDexie.settings,
    restoPlanDexie.roles,
    restoPlanDexie.employees,
    restoPlanDexie.shifts,
    restoPlanDexie.absences,
    restoPlanDexie.shiftTemplates,
    restoPlanDexie.weekTemplates,
    restoPlanDexie.meta,
  ] as const;
}

async function replaceTable<T>(
  table: Table<T, string>,
  items: readonly T[] | undefined,
): Promise<void> {
  await table.clear();
  if (items && items.length > 0) {
    await table.bulkPut([...items]);
  }
}

export async function saveDatabaseAsync(db: Database): Promise<void> {
  await restoPlanDexie.transaction("rw", [...getActiveTables()], async () => {
    await restoPlanDexie.settings.clear();
    await restoPlanDexie.settings.put(db.settings);

    await replaceTable(restoPlanDexie.roles, db.roles);
    await replaceTable(restoPlanDexie.employees, db.employees);
    await replaceTable(restoPlanDexie.shifts, db.shifts);
    await replaceTable(restoPlanDexie.absences, db.absences);
    await replaceTable(restoPlanDexie.shiftTemplates, db.shiftTemplates);
    await replaceTable(restoPlanDexie.weekTemplates, db.weekTemplates);

    await restoPlanDexie.meta.put({
      key: LOCKED_DATES_META_KEY,
      value: JSON.stringify(db.lockedDates ?? []),
    });
    await restoPlanDexie.meta.put({
      key: PUBLISHED_WEEKS_META_KEY,
      value: JSON.stringify(db.publishedWeeks ?? []),
    });
    await restoPlanDexie.meta.put({
      key: WEEK_TEMPLATE_ASSIGNMENTS_META_KEY,
      value: JSON.stringify(db.weekTemplateAssignments ?? {}),
    });
    await restoPlanDexie.meta.put({
      key: PUBLISHED_WEEK_TEMPLATES_META_KEY,
      value: JSON.stringify(db.publishedWeekTemplates ?? {}),
    });
  });
}

export async function listSnapshots(): Promise<DatabaseSnapshot[]> {
  const all = await restoPlanDexie.snapshots
    .orderBy("createdAt")
    .reverse()
    .toArray();
  return all;
}

export async function createSnapshot(
  db: Database,
  reason: string,
): Promise<DatabaseSnapshot> {
  const snapshot: DatabaseSnapshot = {
    id: generateId("snap"),
    createdAt: new Date().toISOString(),
    reason,
    data: structuredClone(db),
  };
  await restoPlanDexie.transaction("rw", restoPlanDexie.snapshots, async () => {
    await restoPlanDexie.snapshots.put(snapshot);
    const all = await restoPlanDexie.snapshots
      .orderBy("createdAt")
      .reverse()
      .toArray();
    if (all.length > MAX_SNAPSHOTS) {
      const staleIds = all.slice(MAX_SNAPSHOTS).map((s) => s.id);
      await restoPlanDexie.snapshots.bulkDelete(staleIds);
    }
  });
  return snapshot;
}

export async function deleteSnapshot(snapshotId: string): Promise<void> {
  await restoPlanDexie.snapshots.delete(snapshotId);
}

/**
 * Clears all active planning tables and scheduling metadata while preserving
 * local snapshots so the user can still recover after restarting onboarding.
 */
export async function clearDatabaseAsync(): Promise<void> {
  await restoPlanDexie.transaction("rw", [...getActiveTables()], async () => {
    await Promise.all([
      restoPlanDexie.settings.clear(),
      restoPlanDexie.roles.clear(),
      restoPlanDexie.employees.clear(),
      restoPlanDexie.shifts.clear(),
      restoPlanDexie.absences.clear(),
      restoPlanDexie.shiftTemplates.clear(),
      restoPlanDexie.weekTemplates.clear(),
      restoPlanDexie.meta.delete(ONBOARDING_META_KEY),
      restoPlanDexie.meta.delete(LOCKED_DATES_META_KEY),
      restoPlanDexie.meta.delete(PUBLISHED_WEEKS_META_KEY),
      restoPlanDexie.meta.delete(WEEK_TEMPLATE_ASSIGNMENTS_META_KEY),
      restoPlanDexie.meta.delete(PUBLISHED_WEEK_TEMPLATES_META_KEY),
    ]);
  });
}

export const dexieStorageAdapter: StorageAdapter = {
  loadDatabase: loadDatabaseAsync,
  saveDatabase: saveDatabaseAsync,
  clearDatabase: clearDatabaseAsync,
  setOnboardingCompleted,
  listSnapshots,
  createSnapshot,
  deleteSnapshot,
};
