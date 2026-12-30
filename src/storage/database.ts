import Dexie, { type Table } from "dexie";
import {
  createEmptyDatabase,
  DEFAULT_SETTINGS,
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
import { validateDatabasePayload } from "./importExport";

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

interface MetaArrayResult {
  values: string[];
  corrupted: boolean;
}

function parseStringArrayMeta(raw: string | undefined): MetaArrayResult {
  if (!raw) return { values: [], corrupted: false };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.every((item): item is string => typeof item === "string")
    ) {
      return { values: parsed, corrupted: false };
    }
    return { values: [], corrupted: true };
  } catch (error) {
    console.error("Invalid string array in IndexedDB meta table:", error);
    return { values: [], corrupted: true };
  }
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
    const corruptedFields: string[] = [];
    if (lockedMeta.corrupted) corruptedFields.push("jours verrouillés");
    if (publishedMeta.corrupted) corruptedFields.push("semaines publiées");
    return {
      database: {
        settings: { ...DEFAULT_SETTINGS, ...settingsArr[0] },
        roles: roles.sort((a, b) => a.sortOrder - b.sortOrder),
        employees,
        shifts,
        absences,
        shiftTemplates,
        weekTemplates: weekTemplates.sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt),
        ),
        lockedDates: lockedMeta.values,
        publishedWeeks: publishedMeta.values,
      },
      needsOnboarding: false,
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

export async function saveDatabaseAsync(db: Database): Promise<void> {
  await restoPlanDexie.transaction(
    "rw",
    [
      restoPlanDexie.settings,
      restoPlanDexie.roles,
      restoPlanDexie.employees,
      restoPlanDexie.shifts,
      restoPlanDexie.absences,
      restoPlanDexie.shiftTemplates,
      restoPlanDexie.weekTemplates,
      restoPlanDexie.meta,
    ],
    async () => {
      await restoPlanDexie.settings.clear();
      await restoPlanDexie.settings.put(db.settings);

      await restoPlanDexie.roles.clear();
      if (db.roles.length > 0) await restoPlanDexie.roles.bulkPut(db.roles);

      await restoPlanDexie.employees.clear();
      if (db.employees.length > 0) {
        await restoPlanDexie.employees.bulkPut(db.employees);
      }

      await restoPlanDexie.shifts.clear();
      if (db.shifts.length > 0) await restoPlanDexie.shifts.bulkPut(db.shifts);

      await restoPlanDexie.absences.clear();
      if (db.absences.length > 0) {
        await restoPlanDexie.absences.bulkPut(db.absences);
      }

      await restoPlanDexie.shiftTemplates.clear();
      if (db.shiftTemplates && db.shiftTemplates.length > 0) {
        await restoPlanDexie.shiftTemplates.bulkPut(db.shiftTemplates);
      }

      await restoPlanDexie.weekTemplates.clear();
      if (db.weekTemplates && db.weekTemplates.length > 0) {
        await restoPlanDexie.weekTemplates.bulkPut(db.weekTemplates);
      }

      await restoPlanDexie.meta.put({
        key: LOCKED_DATES_META_KEY,
        value: JSON.stringify(db.lockedDates ?? []),
      });
      await restoPlanDexie.meta.put({
        key: PUBLISHED_WEEKS_META_KEY,
        value: JSON.stringify(db.publishedWeeks ?? []),
      });
    },
  );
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
  await restoPlanDexie.transaction(
    "rw",
    [
      restoPlanDexie.settings,
      restoPlanDexie.roles,
      restoPlanDexie.employees,
      restoPlanDexie.shifts,
      restoPlanDexie.absences,
      restoPlanDexie.shiftTemplates,
      restoPlanDexie.weekTemplates,
      restoPlanDexie.meta,
    ],
    async () => {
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
      ]);
    },
  );
}
