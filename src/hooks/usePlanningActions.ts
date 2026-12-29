import { useRef, useState } from "react";
import type { HalfDayConfigGetter } from "../domain/analytics";
import {
  autoPlanWeek,
  copyPreviousWeekShifts,
  fillGapsWithExtras,
} from "../domain/scheduler";
import type {
  DateInfo,
  Database,
  ServiceType,
  Shift,
  ShiftInput,
} from "../types";
import {
  generateId,
  getDayOfWeekIndex,
  getISOWeekKey,
  parseISODate,
} from "../utils/time";
import type { ShowToast } from "./useToast";
import type { UndoControls } from "./useUndoableDb";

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
  /** Called after a shift has been saved or deleted from the shift modal. */
  onShiftModalDone: () => void;
}

export function isWeekPublishedInDb(db: Database, weekKey: string): boolean {
  return (db.publishedWeeks ?? []).includes(weekKey);
}

export function isDateLockedInDb(db: Database, dateIso: string): boolean {
  const weekKey = getISOWeekKey(parseISODate(dateIso));
  return (
    (db.lockedDates ?? []).includes(dateIso) || isWeekPublishedInDb(db, weekKey)
  );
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
  onShiftModalDone,
}: UsePlanningActionsParams) {
  const [pendingAutoPlan, setPendingAutoPlan] = useState<boolean>(false);
  const dropIdRef = useRef<number>(0);
  const handledDropIdRef = useRef<number>(0);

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
      if (current.has(weekKey)) current.delete(weekKey);
      else current.add(weekKey);
      return { ...prev, publishedWeeks: Array.from(current) };
    });
    showToast(
      isPublished
        ? "Planning repassé en brouillon (édition autorisée)."
        : "Planning publié et verrouillé.",
      "success",
      undoAction,
    );
  };

  const activeWeekKey = getISOWeekKey(activeMonday);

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

  const handleCopyPreviousWeek = (): void => {
    if (!ensureWeekUnlocked()) return;
    if (weekDates.some((d) => isDateLockedInDb(db, d.iso))) {
      showToast(
        "Une ou plusieurs journées de cette semaine sont verrouillées.",
        "error",
      );
      return;
    }
    const result = copyPreviousWeekShifts(db, activeMonday, weekDates);
    if (result.copiedCount === 0) {
      showToast("Aucun créneau trouvé sur la semaine précédente.", "info");
      return;
    }
    pushUndo();
    setDb((prev) => ({ ...prev, shifts: result.shifts }));
    showToast(
      `${result.copiedCount} créneaux copiés depuis la semaine précédente.`,
      "success",
      undoAction,
    );
  };

  const handleSaveShift = (shiftData: ShiftInput): void => {
    if (isDateLockedInDb(db, shiftData.date)) {
      showToast(
        "Journée ou semaine verrouillée : impossible de modifier ce créneau.",
        "error",
      );
      return;
    }
    pushUndo();
    setDb((prev) => {
      const existingIdx = prev.shifts.findIndex(
        (s) =>
          s.employeeId === shiftData.employeeId &&
          s.date === shiftData.date &&
          s.service === shiftData.service,
      );
      const newShifts = [...prev.shifts];
      const wk = getISOWeekKey(parseISODate(shiftData.date));
      if (existingIdx >= 0) {
        newShifts[existingIdx] = {
          ...newShifts[existingIdx],
          ...shiftData,
          weekKey: wk,
        };
      } else {
        newShifts.push({ id: generateId("sh"), weekKey: wk, ...shiftData });
      }
      return { ...prev, shifts: newShifts };
    });
    onShiftModalDone();
    showToast("Créneau enregistré.", "success", undoAction);
  };

  const handleDeleteShift = (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
  ): void => {
    if (isDateLockedInDb(db, dateIso)) {
      showToast(
        "Journée ou semaine verrouillée : impossible de supprimer ce créneau.",
        "error",
      );
      return;
    }
    pushUndo();
    setDb((prev) => ({
      ...prev,
      shifts: prev.shifts.filter(
        (s) =>
          !(
            s.employeeId === employeeId &&
            s.date === dateIso &&
            s.service === service
          ),
      ),
    }));
    onShiftModalDone();
    showToast("Créneau supprimé.", "info", undoAction);
  };

  const handleFillGapsWithExtras = (): void => {
    if (!ensureWeekUnlocked()) return;
    if (weekDates.some((d) => isDateLockedInDb(db, d.iso))) {
      showToast(
        "Déverrouillez les journées avant de combler avec les Extras.",
        "error",
      );
      return;
    }
    const result = fillGapsWithExtras(
      db,
      activeMonday,
      weekDates,
      activeServices,
      getHalfDayConfig,
    );
    if (!result.hasExtras) {
      showToast("Aucun équipier EXTRA disponible.", "error");
      return;
    }
    if (result.addedCount > 0) {
      pushUndo();
      setDb((prev) => ({ ...prev, shifts: result.shifts }));
      showToast(
        `${result.addedCount} créneau${result.addedCount > 1 ? "x" : ""} comblé${result.addedCount > 1 ? "s" : ""} par les Extras.`,
        "success",
        undoAction,
      );
    } else {
      showToast("Aucun manque comblable avec les Extras disponibles.", "info");
    }
  };

  const runAutoPlanWeek = async (): Promise<void> => {
    try {
      await saveSnapshotNow("Sauvegarde auto avant auto-planification");
    } catch (error) {
      console.error("Snapshot before auto-plan failed:", error);
      showToast(
        "Sauvegarde de sécurité impossible : auto-planification annulée.",
        "error",
      );
      return;
    }
    pushUndo();
    setDb((prev) => ({
      ...prev,
      shifts: autoPlanWeek(
        prev,
        activeMonday,
        weekDates,
        activeServices,
        getHalfDayConfig,
      ),
    }));
    showToast(
      "Semaine auto-planifiée (Contrats prioritaires puis Extras).",
      "success",
      undoAction,
    );
  };

  const handleAutoPlanWeek = (): void => {
    if (!ensureWeekUnlocked()) return;
    if (weekDates.some((d) => isDateLockedInDb(db, d.iso))) {
      showToast(
        "Déverrouillez les journées avant de lancer l'auto-planification.",
        "error",
      );
      return;
    }
    if (weekShifts.length > 0) {
      setPendingAutoPlan(true);
      return;
    }
    void runAutoPlanWeek();
  };

  const confirmAutoPlan = (): void => {
    setPendingAutoPlan(false);
    void runAutoPlanWeek();
  };

  const handleShiftDrop = (
    shift: Shift,
    targetEmployeeId: string,
    targetDateIso: string,
    targetService: ServiceType,
    isCopy: boolean,
  ): void => {
    const targetDate = parseISODate(targetDateIso);
    const weekKey = getISOWeekKey(targetDate);
    const serviceChanged = shift.service !== targetService;
    const targetConfig = serviceChanged
      ? getHalfDayConfig(getDayOfWeekIndex(targetDate), targetService)
      : null;
    const updatedHours = targetConfig
      ? { startTime: targetConfig.startTime, endTime: targetConfig.endTime }
      : {};

    const isSameCell =
      shift.employeeId === targetEmployeeId &&
      shift.date === targetDateIso &&
      shift.service === targetService;
    if (!isCopy && isSameCell) return;

    if (!isCopy && isDateLockedInDb(db, shift.date)) {
      showToast(
        "La journée source est verrouillée : impossible de déplacer ce créneau.",
        "error",
      );
      return;
    }
    if (isDateLockedInDb(db, targetDateIso)) {
      showToast(
        "La journée cible est verrouillée : impossible d'y déposer un créneau.",
        "error",
      );
      return;
    }

    const dropId = ++dropIdRef.current;
    setDb((prev) => {
      const hasConflict = prev.shifts.some(
        (s) =>
          s.employeeId === targetEmployeeId &&
          s.date === targetDateIso &&
          s.service === targetService &&
          (isCopy || s.id !== shift.id),
      );
      if (hasConflict) {
        if (handledDropIdRef.current !== dropId) {
          handledDropIdRef.current = dropId;
          queueMicrotask(() => {
            showToast(
              "Cet équipier a déjà un créneau sur ce service.",
              "error",
            );
          });
        }
        return prev;
      }

      if (handledDropIdRef.current !== dropId) {
        handledDropIdRef.current = dropId;
        pushUndo(prev);
        queueMicrotask(() => {
          showToast(
            isCopy ? "Créneau copié." : "Créneau déplacé.",
            "success",
            undoAction,
          );
        });
      }

      if (isCopy) {
        const clone: Shift = {
          ...shift,
          id: generateId("sh_cpy"),
          weekKey,
          employeeId: targetEmployeeId,
          date: targetDateIso,
          service: targetService,
          ...updatedHours,
        };
        return { ...prev, shifts: [...prev.shifts, clone] };
      }
      return {
        ...prev,
        shifts: prev.shifts.map((s) =>
          s.id === shift.id
            ? {
                ...s,
                weekKey,
                employeeId: targetEmployeeId,
                date: targetDateIso,
                service: targetService,
                ...updatedHours,
              }
            : s,
        ),
      };
    });
  };

  return {
    pendingAutoPlan,
    cancelAutoPlan: (): void => setPendingAutoPlan(false),
    confirmAutoPlan,
    handleCopyPreviousWeek,
    handleSaveShift,
    handleDeleteShift,
    handleFillGapsWithExtras,
    handleAutoPlanWeek,
    handleShiftDrop,
    toggleLockDate,
    togglePublishWeek,
  };
}
