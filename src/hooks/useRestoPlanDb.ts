import { useCallback, useEffect, useRef, useState } from "react";
import {
  createDefaultDatabase,
  createEmptyDatabase,
  createSnapshot,
  deleteSnapshot,
  listSnapshots,
  loadDatabaseAsync,
  saveDatabaseAsync,
  setOnboardingCompleted,
} from "../storage/database";
import {
  applyDatabaseImport,
  type ImportMergeHints,
} from "../storage/importExport";
import type { Database, DatabaseSnapshot, ImportMode } from "../types";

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

export function useRestoPlanDb(): UseRestoPlanDbResult {
  const [db, setDb] = useState<Database>(() => createEmptyDatabase());
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<DatabaseSnapshot[]>([]);
  const skipNextPersistRef = useRef<boolean>(true);

  const refreshSnapshots = useCallback(async (): Promise<void> => {
    try {
      const list = await listSnapshots();
      setSnapshots(list);
    } catch (error) {
      console.error("Failed to list snapshots:", error);
      setStorageError("Impossible de lire les sauvegardes locales.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    const hydrate = async (): Promise<void> => {
      try {
        const [result, loadedSnaps] = await Promise.all([
          loadDatabaseAsync(),
          listSnapshots(),
        ]);
        if (!active) return;
        skipNextPersistRef.current = true;
        setDb(result.database);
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
  }, []);

  useEffect(() => {
    if (!isHydrated || needsOnboarding) return;
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    void saveDatabaseAsync(db).catch((error) => {
      console.error("Failed to persist database to IndexedDB:", error);
      setStorageError("Impossible d'enregistrer les données dans IndexedDB.");
    });
  }, [db, isHydrated, needsOnboarding]);

  const saveSnapshotNow = useCallback(
    async (reason: string): Promise<void> => {
      await createSnapshot(db, reason);
      await refreshSnapshots();
    },
    [db, refreshSnapshots],
  );

  const restoreSnapshot = useCallback(
    async (snapshot: DatabaseSnapshot): Promise<void> => {
      await createSnapshot(db, "Sauvegarde auto avant restauration");
      skipNextPersistRef.current = false;
      setDb(snapshot.data);
      setNeedsOnboarding(false);
      await saveDatabaseAsync(snapshot.data);
      await setOnboardingCompleted(true);
      await refreshSnapshots();
    },
    [db, refreshSnapshots],
  );

  const removeSnapshot = useCallback(
    async (snapshotId: string): Promise<void> => {
      await deleteSnapshot(snapshotId);
      await refreshSnapshots();
    },
    [refreshSnapshots],
  );

  const importDatabase = useCallback(
    async (
      incoming: Database,
      mode: ImportMode,
      mergeHints?: ImportMergeHints,
    ): Promise<void> => {
      if (!needsOnboarding) {
        await createSnapshot(
          db,
          mode === "replace"
            ? "Sauvegarde auto avant import (remplacement)"
            : "Sauvegarde auto avant import (fusion)",
        );
      }
      const next = needsOnboarding
        ? incoming
        : applyDatabaseImport(db, incoming, mode, mergeHints);
      setDb(next);
      setNeedsOnboarding(false);
      await saveDatabaseAsync(next);
      await setOnboardingCompleted(true);
      await refreshSnapshots();
    },
    [db, needsOnboarding, refreshSnapshots],
  );

  const completeOnboarding = useCallback(
    async (initialDb: Database): Promise<void> => {
      skipNextPersistRef.current = false;
      setDb(initialDb);
      setNeedsOnboarding(false);
      await saveDatabaseAsync(initialDb);
      await setOnboardingCompleted(true);
      await refreshSnapshots();
    },
    [refreshSnapshots],
  );

  const loadDemoDatabase = useCallback(async (): Promise<void> => {
    if (!needsOnboarding) {
      await createSnapshot(db, "Sauvegarde auto avant chargement démo");
    }
    const demo = createDefaultDatabase();
    skipNextPersistRef.current = false;
    setDb(demo);
    setNeedsOnboarding(false);
    await saveDatabaseAsync(demo);
    await setOnboardingCompleted(true);
    await refreshSnapshots();
  }, [db, needsOnboarding, refreshSnapshots]);

  const resetToOnboarding = useCallback(async (): Promise<void> => {
    if (db.employees.length > 0 || db.shifts.length > 0) {
      await createSnapshot(db, "Sauvegarde auto avant nouvel onboarding");
    }
    skipNextPersistRef.current = true;
    await setOnboardingCompleted(false);
    setDb(createEmptyDatabase());
    setNeedsOnboarding(true);
    await refreshSnapshots();
  }, [db, refreshSnapshots]);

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
