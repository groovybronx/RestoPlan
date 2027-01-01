import { resolveTemplateForWeek } from "../../domain/weekTemplates";
import type { Database, DateInfo } from "../../types";
import { getISOWeekKey, parseISODate } from "../../utils/time";
import type { ShowToast } from "../useToast";
import type { UndoControls } from "../useUndoableDb";

export function isWeekPublishedInDb(db: Database, weekKey: string): boolean {
  return (db.publishedWeeks ?? []).includes(weekKey);
}

export function isDateLockedInDb(db: Database, dateIso: string): boolean {
  const weekKey = getISOWeekKey(parseISODate(dateIso));
  return (
    (db.lockedDates ?? []).includes(dateIso) || isWeekPublishedInDb(db, weekKey)
  );
}

interface UseWeekLockAndPublishParams {
  db: Database;
  setDb: React.Dispatch<React.SetStateAction<Database>>;
  showToast: ShowToast;
  pushUndo: UndoControls["pushUndo"];
  undoAction: { label: string; onClick: () => void };
  saveSnapshotNow: (reason: string) => Promise<void>;
  activeWeekKey: string;
  weekDates: DateInfo[];
}

export function useWeekLockAndPublish({
  db,
  setDb,
  showToast,
  pushUndo,
  undoAction,
  saveSnapshotNow,
  activeWeekKey,
  weekDates,
}: UseWeekLockAndPublishParams) {
  const toggleLockDate = (dateIso: string): void => {
    const isCurrentlyLocked = (db.lockedDates ?? []).includes(dateIso);
    pushUndo();
    setDb((prev) => {
      const current = new Set(prev.lockedDates ?? []);
      if (current.has(dateIso)) current.delete(dateIso);
      else current.add(dateIso);
      return { ...prev, lockedDates: Array.from(current) };
    });
    showToast(
      isCurrentlyLocked ? "Journée déverrouillée." : "Journée verrouillée.",
      "info",
      undoAction,
    );
  };

  const togglePublishWeek = (weekKey: string): void => {
    const isPublished = isWeekPublishedInDb(db, weekKey);
    pushUndo();
    setDb((prev) => {
      const current = new Set(prev.publishedWeeks ?? []);
      const nextPublishedTemplates = { ...(prev.publishedWeekTemplates ?? {}) };
      if (current.has(weekKey)) {
        current.delete(weekKey);
        delete nextPublishedTemplates[weekKey];
      } else {
        current.add(weekKey);
        // Freeze the active template snapshot so future edits never mutate published weeks
        nextPublishedTemplates[weekKey] = structuredClone(
          resolveTemplateForWeek(prev, weekKey),
        );
      }
      return {
        ...prev,
        publishedWeeks: Array.from(current),
        publishedWeekTemplates: nextPublishedTemplates,
      };
    });
    showToast(
      isPublished
        ? "Planning repassé en brouillon (édition autorisée)."
        : "Planning publié et verrouillé (besoins figés).",
      "success",
      undoAction,
    );
  };

  const ensureWeekUnlocked = (): boolean => {
    if (isWeekPublishedInDb(db, activeWeekKey)) {
      showToast(
        "Semaine publiée et verrouillée. Repassez en brouillon pour modifier.",
        "error",
      );
      return false;
    }
    return true;
  };

  const ensureWeekEditable = (lockedDateMessage: string): boolean => {
    if (!ensureWeekUnlocked()) return false;
    if (weekDates.some((d) => isDateLockedInDb(db, d.iso))) {
      showToast(lockedDateMessage, "error");
      return false;
    }
    return true;
  };

  const saveSafetySnapshot = async (
    reason: string,
    errorMessage: string,
    logContext: string,
  ): Promise<boolean> => {
    try {
      await saveSnapshotNow(reason);
      return true;
    } catch (error) {
      console.error(logContext, error);
      showToast(errorMessage, "error");
      return false;
    }
  };

  return {
    toggleLockDate,
    togglePublishWeek,
    ensureWeekUnlocked,
    ensureWeekEditable,
    saveSafetySnapshot,
  };
}
