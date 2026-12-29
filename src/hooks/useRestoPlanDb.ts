import { useCallback, useEffect, useRef, useState } from "react";
import {
  createDefaultDatabase,
  createSnapshot,
  deleteSnapshot,
  listSnapshots,
  loadDatabaseAsync,
  saveDatabaseAsync,
} from "../storage/database";
import { applyDatabaseImport } from "../storage/importExport";
import type { Database, DatabaseSnapshot, ImportMode } from "../types";

export interface UseRestoPlanDbResult {
  db: Database;
  setDb: React.Dispatch<React.SetStateAction<Database>>;
  isHydrated: boolean;
  storageError: string | null;
  snapshots: DatabaseSnapshot[];
  refreshSnapshots: () => Promise<void>;
  saveSnapshotNow: (reason: string) => Promise<void>;
  restoreSnapshot: (snapshot: DatabaseSnapshot) => Promise<void>;
  removeSnapshot: (snapshotId: string) => Promise<void>;
  importDatabase: (incoming: Database, mode: ImportMode) => Promise<void>;
  resetDatabase: () => Promise<void>;
}

export function useRestoPlanDb(): UseRestoPlanDbResult {
  const [db, setDb] = useState<Database>(() => createDefaultDatabase());
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<DatabaseSnapshot[]>([]);
  const skipNextPersistRef = useRef<boolean>(true);

  const refreshSnapshots = useCallback(async (): Promise<void> => {
    try {
      const list = await listSnapshots();
      setSnapshots(list);
    } catch (error) {
      console.error("Failed to list snapshots:", error);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const hydrate = async (): Promise<void> => {
      try {
        const [loadedDb, loadedSnaps] = await Promise.all([
          loadDatabaseAsync(),
          listSnapshots(),
        ]);
        if (!active) return;
        skipNextPersistRef.current = true;
        setDb(loadedDb);
        setSnapshots(loadedSnaps);
        setStorageError(null);
      } catch (error) {
        console.error("Failed to hydrate IndexedDB:", error);
        if (active) {
          setStorageError(
            "Erreur de chargement IndexedDB. Données par défaut chargées.",
          );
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
    if (!isHydrated) return;
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    void saveDatabaseAsync(db).catch((error) => {
      console.error("Failed to persist database to IndexedDB:", error);
      setStorageError("Impossible d'enregistrer les données dans IndexedDB.");
    });
  }, [db, isHydrated]);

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
      await saveDatabaseAsync(snapshot.data);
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
    async (incoming: Database, mode: ImportMode): Promise<void> => {
      await createSnapshot(
        db,
        mode === "replace"
          ? "Sauvegarde auto avant import (remplacement)"
          : "Sauvegarde auto avant import (fusion)",
      );
      const next = applyDatabaseImport(db, incoming, mode);
      setDb(next);
      await saveDatabaseAsync(next);
      await refreshSnapshots();
    },
    [db, refreshSnapshots],
  );

  const resetDatabase = useCallback(async (): Promise<void> => {
    await createSnapshot(db, "Sauvegarde auto avant réinitialisation");
    const fresh = createDefaultDatabase();
    setDb(fresh);
    await saveDatabaseAsync(fresh);
    await refreshSnapshots();
  }, [db, refreshSnapshots]);

  return {
    db,
    setDb,
    isHydrated,
    storageError,
    snapshots,
    refreshSnapshots,
    saveSnapshotNow,
    restoreSnapshot,
    removeSnapshot,
    importDatabase,
    resetDatabase,
  };
}
