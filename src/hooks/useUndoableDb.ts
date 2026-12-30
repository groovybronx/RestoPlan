import { useCallback, useEffect, useRef, useState } from "react";
import type { Database } from "../types";

const MAX_UNDO_LEVELS = 20;

export interface UndoControls {
  /** Records the given snapshot (or current database) as an undo point. */
  pushUndo: (snapshot?: Database) => void;
  /** Restores the latest undo point. Returns false when the history is empty. */
  undo: () => boolean;
  /** Re-applies the latest undone state. Returns false when empty. */
  redo: () => boolean;
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * In-memory undo/redo history (last 20 destructive actions). Persistence across
 * reloads is handled separately by the IndexedDB snapshots.
 */
export function useUndoableDb(
  db: Database,
  setDb: React.Dispatch<React.SetStateAction<Database>>,
): UndoControls {
  const undoStackRef = useRef<Database[]>([]);
  const redoStackRef = useRef<Database[]>([]);
  const dbRef = useRef<Database>(db);
  const [counts, setCounts] = useState<{ undo: number; redo: number }>({
    undo: 0,
    redo: 0,
  });

  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const syncCounts = useCallback((): void => {
    setCounts({
      undo: undoStackRef.current.length,
      redo: redoStackRef.current.length,
    });
  }, []);

  const pushUndo = useCallback(
    (snapshot?: Database): void => {
      const captured = snapshot ?? dbRef.current;
      undoStackRef.current.push(captured);
      if (undoStackRef.current.length > MAX_UNDO_LEVELS) {
        undoStackRef.current.shift();
      }
      redoStackRef.current = [];
      syncCounts();
    },
    [syncCounts],
  );

  const undo = useCallback((): boolean => {
    const previous = undoStackRef.current.pop();
    if (!previous) return false;
    redoStackRef.current.push(dbRef.current);
    dbRef.current = previous;
    setDb(previous);
    syncCounts();
    return true;
  }, [setDb, syncCounts]);

  const redo = useCallback((): boolean => {
    const next = redoStackRef.current.pop();
    if (!next) return false;
    undoStackRef.current.push(dbRef.current);
    dbRef.current = next;
    setDb(next);
    syncCounts();
    return true;
  }, [setDb, syncCounts]);

  return {
    pushUndo,
    undo,
    redo,
    canUndo: counts.undo > 0,
    canRedo: counts.redo > 0,
  };
}
