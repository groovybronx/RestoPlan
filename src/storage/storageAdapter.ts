import type { Database, DatabaseSnapshot } from "../types";

export interface LoadDatabaseResult {
  database: Database;
  needsOnboarding: boolean;
  migrated?: boolean;
  warning?: string;
}

/**
 * Persistence boundary separating state orchestration (`useRestoPlanDb`) from
 * the concrete storage backend (currently IndexedDB via Dexie).
 * Future cloud-sync or hybrid adapters implement this exact contract.
 */
export interface StorageAdapter {
  loadDatabase: () => Promise<LoadDatabaseResult>;
  saveDatabase: (db: Database) => Promise<void>;
  clearDatabase: () => Promise<void>;
  setOnboardingCompleted: (completed: boolean) => Promise<void>;
  listSnapshots: () => Promise<DatabaseSnapshot[]>;
  createSnapshot: (db: Database, reason: string) => Promise<DatabaseSnapshot>;
  deleteSnapshot: (snapshotId: string) => Promise<void>;
}
