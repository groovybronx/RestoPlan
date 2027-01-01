import { useCallback, useEffect, useRef, useState } from "react";
import { createDefaultDatabase, createEmptyDatabase } from "../data/defaults";
import { buildDefaultWeekTemplateFromSettings } from "../domain/weekTemplates";
import { dexieStorageAdapter } from "../storage/database";
import { applyDatabaseImport } from "../storage/importExport";
import type { StorageAdapter } from "../storage/storageAdapter";
import type {
  Database,
  DatabaseSnapshot,
  ImportMergeHints,
  ImportMode,
} from "../types";

export interface UseRestoPlanDbResult {
  db: Database;
  setDb: React.Dispatch<React.SetStateAction<Database>>;
  isHydrated: boolean;
  needsOnboarding: boolean;
  storageError: string | null;
  dismissStorageError: () => void;
  snapshots: DatabaseSnapshot[];
  refreshSnapshots: () => Promise<void>;
  saveSnapshotNow: (reason: string) => Promise<void>;
  restoreSnapshot: (snapshot: DatabaseSnapshot) => Promise<void>;
  removeSnapshot: (snapshotId: string) => Promise<void>;
  importDatabase: (
    incoming: Database,
    mode: ImportMode,
    mergeHints?: ImportMergeHints,
  ) => Promise<void>;
  completeOnboarding: (initialDb: Database) => Promise<void>;
  loadDemoDatabase: () => Promise<void>;
  resetToOnboarding: () => Promise<void>;
}

function ensureDefaultWeekTemplate(database: Database): {
  db: Database;
  migrated: boolean;
} {
  const existing = database.weekTemplates ?? [];
  if (existing.some((t) => t.isDefault)) {
    return { db: database, migrated: false };
  }
  const defaultTpl = buildDefaultWeekTemplateFromSettings(
    database.settings,
    database.roles,
  );
  return {
    db: {
      ...database,
      weekTemplates: [defaultTpl, ...existing],
    },
    migrated: true,
  };
}

export function useRestoPlanDb(
  adapter: StorageAdapter = dexieStorageAdapter,
): UseRestoPlanDbResult {
  const [db, setDb] = useState<Database>(() => createEmptyDatabase());
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<DatabaseSnapshot[]>([]);
  const skipPersistDbRef = useRef<Database | null>(null);
  const persistQueueRef = useRef<Promise<void>>(Promise.resolve());
  const dbRef = useRef<Database>(db);

  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const enqueuePersist = useCallback(
    (nextDb: Database): Promise<void> => {
      const nextTask = persistQueueRef.current
        .catch(() => {
          // Keep queue alive after a prior failed write (error already surfaced).
        })
        .then(() => adapter.saveDatabase(nextDb));
      persistQueueRef.current = nextTask;
      return nextTask;
    },
    [adapter],
  );

  const refreshSnapshots = useCallback(async (): Promise<void> => {
    try {
      const list = await adapter.listSnapshots();
      setSnapshots(list);
    } catch (error) {
      console.error("Failed to list snapshots:", error);
      setStorageError("Impossible de lire les sauvegardes locales.");
    }
  }, [adapter]);

  useEffect(() => {
    let active = true;
    const hydrate = async (): Promise<void> => {
      try {
        const [result, loadedSnaps] = await Promise.all([
          adapter.loadDatabase(),
          adapter.listSnapshots(),
        ]);
        if (!active) return;
        const hydrated = result.needsOnboarding
          ? { db: result.database, migrated: false }
          : ensureDefaultWeekTemplate(result.database);
        const shouldPersist =
          !result.needsOnboarding &&
          (hydrated.migrated || Boolean(result.migrated));
        skipPersistDbRef.current = shouldPersist ? null : hydrated.db;
        setDb(hydrated.db);
        setNeedsOnboarding(result.needsOnboarding);
        setSnapshots(loadedSnaps);
        setStorageError(result.warning ?? null);
      } catch (error) {
        console.error("Failed to hydrate IndexedDB:", error);
        if (active) {
          setStorageError(
            "Erreur de chargement IndexedDB. Mode vierge activé.",
          );
          setNeedsOnboarding(true);
        }
      } finally {
        if (active) setIsHydrated(true);
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, [adapter]);

  useEffect(() => {
    if (!isHydrated || needsOnboarding) return;
    if (skipPersistDbRef.current === db) {
      skipPersistDbRef.current = null;
      return;
    }
    void enqueuePersist(db).catch((error) => {
      console.error("Failed to persist database to IndexedDB:", error);
      setStorageError("Impossible d'enregistrer les données dans IndexedDB.");
    });
  }, [db, enqueuePersist, isHydrated, needsOnboarding]);

  const saveSnapshotNow = useCallback(
    async (reason: string): Promise<void> => {
      await adapter.createSnapshot(dbRef.current, reason);
      await refreshSnapshots();
    },
    [adapter, refreshSnapshots],
  );

  const commitDatabaseState = useCallback(
    async (
      nextDb: Database,
      options?: { ensureDefaultTemplate?: boolean },
    ): Promise<void> => {
      const prepared = options?.ensureDefaultTemplate
        ? ensureDefaultWeekTemplate(nextDb).db
        : nextDb;
      await enqueuePersist(prepared);
      await adapter.setOnboardingCompleted(true);
      skipPersistDbRef.current = prepared;
      dbRef.current = prepared;
      setDb(prepared);
      setNeedsOnboarding(false);
      await refreshSnapshots();
    },
    [adapter, enqueuePersist, refreshSnapshots],
  );

  const restoreSnapshot = useCallback(
    async (snapshot: DatabaseSnapshot): Promise<void> => {
      await adapter.createSnapshot(
        dbRef.current,
        "Sauvegarde auto avant restauration",
      );
      await commitDatabaseState(snapshot.data);
    },
    [adapter, commitDatabaseState],
  );

  const removeSnapshot = useCallback(
    async (snapshotId: string): Promise<void> => {
      await adapter.deleteSnapshot(snapshotId);
      await refreshSnapshots();
    },
    [adapter, refreshSnapshots],
  );

  const importDatabase = useCallback(
    async (
      incoming: Database,
      mode: ImportMode,
      mergeHints?: ImportMergeHints,
    ): Promise<void> => {
      const currentDb = dbRef.current;
      if (!needsOnboarding) {
        await adapter.createSnapshot(
          currentDb,
          mode === "replace"
            ? "Sauvegarde auto avant import (remplacement)"
            : "Sauvegarde auto avant import (fusion)",
        );
      }
      const rawNext = needsOnboarding
        ? incoming
        : applyDatabaseImport(currentDb, incoming, mode, mergeHints);
      await commitDatabaseState(rawNext, { ensureDefaultTemplate: true });
    },
    [adapter, commitDatabaseState, needsOnboarding],
  );

  const completeOnboarding = useCallback(
    async (initialDb: Database): Promise<void> => {
      await commitDatabaseState(initialDb, { ensureDefaultTemplate: true });
    },
    [commitDatabaseState],
  );

  const loadDemoDatabase = useCallback(async (): Promise<void> => {
    if (!needsOnboarding) {
      await adapter.createSnapshot(
        dbRef.current,
        "Sauvegarde auto avant chargement démo",
      );
    }
    await commitDatabaseState(createDefaultDatabase(), {
      ensureDefaultTemplate: true,
    });
  }, [adapter, commitDatabaseState, needsOnboarding]);

  const resetToOnboarding = useCallback(async (): Promise<void> => {
    const currentDb = dbRef.current;
    if (currentDb.employees.length > 0 || currentDb.shifts.length > 0) {
      await adapter.createSnapshot(
        currentDb,
        "Sauvegarde auto avant nouvel onboarding",
      );
    }
    await persistQueueRef.current.catch(() => {
      // Wait for any in-flight write to settle before clearing tables.
    });
    await adapter.clearDatabase();
    const empty = createEmptyDatabase();
    skipPersistDbRef.current = empty;
    dbRef.current = empty;
    setDb(empty);
    setNeedsOnboarding(true);
    await refreshSnapshots();
  }, [adapter, refreshSnapshots]);

  const dismissStorageError = useCallback((): void => {
    setStorageError(null);
  }, []);

  return {
    db,
    setDb,
    isHydrated,
    needsOnboarding,
    storageError,
    dismissStorageError,
    snapshots,
    refreshSnapshots,
    saveSnapshotNow,
    restoreSnapshot,
    removeSnapshot,
    importDatabase,
    completeOnboarding,
    loadDemoDatabase,
    resetToOnboarding,
  };
}
