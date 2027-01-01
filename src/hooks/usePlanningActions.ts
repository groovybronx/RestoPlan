import { useEffect, useRef } from "react";
import type {
  ExpectedSlotsGetter,
  HalfDayConfigGetter,
} from "../domain/analytics";
import type { DateInfo, Database, ServiceType, Shift } from "../types";
import { getISOWeekKey } from "../utils/time";
import { useAutoPlanAndTemplatesActions } from "./planning/useAutoPlanAndTemplatesActions";
import { useShiftMutations } from "./planning/useShiftMutations";
import {
  isDateLockedInDb,
  isWeekPublishedInDb,
  useWeekLockAndPublish,
} from "./planning/useWeekLockAndPublish";
import type { ShowToast } from "./useToast";
import type { UndoControls } from "./useUndoableDb";

export { isDateLockedInDb, isWeekPublishedInDb };

interface UsePlanningActionsParams {
  db: Database;
  setDb: React.Dispatch<React.SetStateAction<Database>>;
  showToast: ShowToast;
  pushUndo: UndoControls["pushUndo"];
  undoAction: { label: string; onClick: () => void };
  saveSnapshotNow: (reason: string) => Promise<void>;
  activeMonday: Date;
  weekDates: DateInfo[];
  weekShifts: Shift[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  getExpectedSlots: ExpectedSlotsGetter;
  /** Called after a shift has been saved or deleted from the shift modal. */
  onShiftModalDone: () => void;
}

export function usePlanningActions({
  db,
  setDb,
  showToast,
  pushUndo,
  undoAction,
  saveSnapshotNow,
  activeMonday,
  weekDates,
  weekShifts,
  activeServices,
  getHalfDayConfig,
  getExpectedSlots,
  onShiftModalDone,
}: UsePlanningActionsParams) {
  const dbRef = useRef<Database>(db);
  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const activeWeekKey = getISOWeekKey(activeMonday);

  const {
    toggleLockDate,
    togglePublishWeek,
    ensureWeekEditable,
    saveSafetySnapshot,
  } = useWeekLockAndPublish({
    db,
    setDb,
    showToast,
    pushUndo,
    undoAction,
    saveSnapshotNow,
    activeWeekKey,
    weekDates,
  });

  const shiftMutations = useShiftMutations({
    db,
    setDb,
    showToast,
    pushUndo,
    undoAction,
    weekDates,
    getHalfDayConfig,
    ensureWeekEditable,
    onShiftModalDone,
  });

  const autoPlanAndTemplates = useAutoPlanAndTemplatesActions({
    db,
    dbRef,
    setDb,
    showToast,
    pushUndo,
    undoAction,
    activeMonday,
    activeWeekKey,
    weekDates,
    weekShifts,
    activeServices,
    getHalfDayConfig,
    getExpectedSlots,
    ensureWeekEditable,
    saveSafetySnapshot,
  });

  return {
    ...autoPlanAndTemplates,
    ...shiftMutations,
    toggleLockDate,
    togglePublishWeek,
  };
}
