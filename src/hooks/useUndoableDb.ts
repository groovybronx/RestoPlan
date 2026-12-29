import { useCallback, useEffect, useRef } from "react";
import type { Database } from "../types";

const MAX_UNDO_LEVELS = 20;

export interface UndoControls {
  /** Records the given snapshot (or current database) as an undo point. */
  pushUndo: (snapshot?: Database) => void;
  /** Restores the latest undo point. Returns false when the history is empty. */
  undo: () => boolean;
}

/**
 * In-memory undo history (last 20 destructive actions). Persistence across
 * reloads is handled separately by the IndexedDB snapshots.
 */
export function useUndoableDb(
  db: Database,
  setDb: React.Dispatch<React.SetStateAction<Database>>,
): UndoControls {
  const stackRef = useRef<Database[]>([]);
  const dbRef = useRef<Database>(db);

  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const pushUndo = useCallback((snapshot?: Database): void => {
    stackRef.current.push(snapshot ?? dbRef.current);
    if (stackRef.current.length > MAX_UNDO_LEVELS) stackRef.current.shift();
  }, []);

  const undo = useCallback((): boolean => {
    const previous = stackRef.current.pop();
    if (!previous) return false;
    setDb(previous);
    return true;
  }, [setDb]);

  return { pushUndo, undo };
}
