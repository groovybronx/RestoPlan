import { validateShiftDrop } from "../../domain/absences";
import type { HalfDayConfigGetter } from "../../domain/analytics";
import type {
  DateInfo,
  Database,
  ServiceType,
  Shift,
  ShiftInput,
} from "../../types";
import {
  generateId,
  getDayOfWeekIndex,
  getISOWeekKey,
  parseISODate,
} from "../../utils/time";
import type { ShowToast } from "../useToast";
import type { UndoControls } from "../useUndoableDb";
import { isDateLockedInDb } from "./useWeekLockAndPublish";

interface UseShiftMutationsParams {
  db: Database;
  setDb: React.Dispatch<React.SetStateAction<Database>>;
  showToast: ShowToast;
  pushUndo: UndoControls["pushUndo"];
  undoAction: { label: string; onClick: () => void };
  weekDates: DateInfo[];
  getHalfDayConfig: HalfDayConfigGetter;
  ensureWeekEditable: (lockedDateMessage: string) => boolean;
  onShiftModalDone: () => void;
}

export function useShiftMutations({
  db,
  setDb,
  showToast,
  pushUndo,
  undoAction,
  weekDates,
  getHalfDayConfig,
  ensureWeekEditable,
  onShiftModalDone,
}: UseShiftMutationsParams) {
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

  const handleShiftDrop = (
    shift: Shift,
    targetEmployeeId: string,
    targetDateIso: string,
    targetService: ServiceType,
    isCopy: boolean,
  ): void => {
    const targetDate = parseISODate(targetDateIso);
    const targetDayOfWeek = getDayOfWeekIndex(targetDate);
    const weekKey = getISOWeekKey(targetDate);
    const serviceChanged = shift.service !== targetService;
    const targetSlotConfig = getHalfDayConfig(targetDayOfWeek, targetService);
    const updatedHours = serviceChanged
      ? {
          startTime: targetSlotConfig.startTime,
          endTime: targetSlotConfig.endTime,
        }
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

    const targetEmployee = db.employees.find((e) => e.id === targetEmployeeId);
    if (!targetEmployee) {
      showToast("Équipier cible introuvable.", "error");
      return;
    }

    const validation = validateShiftDrop({
      shift,
      targetEmployee,
      targetDateIso,
      targetDayOfWeek,
      targetService,
      isSlotOpen: targetSlotConfig.isOpen,
      isCopy,
      allShifts: db.shifts,
      absences: db.absences,
    });
    if (!validation.allowed) {
      showToast(
        validation.reason ?? "Déplacement impossible sur ce créneau.",
        "error",
      );
      return;
    }

    pushUndo(db);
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
      setDb((prev) => ({ ...prev, shifts: [...prev.shifts, clone] }));
      showToast("Créneau copié.", "success", undoAction);
      return;
    }

    setDb((prev) => ({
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
    }));
    showToast("Créneau déplacé.", "success", undoAction);
  };

  const handleToggleShiftLock = (shiftId: string): void => {
    const target = db.shifts.find((s) => s.id === shiftId);
    if (!target) return;
    if (isDateLockedInDb(db, target.date)) {
      showToast(
        "Journée ou semaine verrouillée : impossible de modifier ce créneau.",
        "error",
      );
      return;
    }
    const nextLocked = !target.isLocked;
    pushUndo();
    setDb((prev) => ({
      ...prev,
      shifts: prev.shifts.map((s) =>
        s.id === shiftId
          ? { ...s, isLocked: nextLocked ? true : undefined }
          : s,
      ),
    }));
    showToast(
      nextLocked
        ? "Créneau épinglé (protégé de l'auto-planning)."
        : "Créneau désépinglé.",
      "info",
      undoAction,
    );
  };

  const handleToggleEmployeeWeekLock = (employeeId: string): void => {
    if (
      !ensureWeekEditable(
        "Une ou plusieurs journées de cette semaine sont verrouillées.",
      )
    ) {
      return;
    }
    const weekDateSet = new Set(weekDates.map((d) => d.iso));
    const empWeekShifts = db.shifts.filter(
      (s) => s.employeeId === employeeId && weekDateSet.has(s.date),
    );
    if (empWeekShifts.length === 0) return;

    const allLocked = empWeekShifts.every((s) => s.isLocked === true);
    const nextLocked = !allLocked;
    const targetIds = new Set(empWeekShifts.map((s) => s.id));

    pushUndo();
    setDb((prev) => ({
      ...prev,
      shifts: prev.shifts.map((s) =>
        targetIds.has(s.id)
          ? { ...s, isLocked: nextLocked ? true : undefined }
          : s,
      ),
    }));
    showToast(
      nextLocked
        ? `${empWeekShifts.length} créneau${empWeekShifts.length > 1 ? "x" : ""} épinglé${empWeekShifts.length > 1 ? "s" : ""} pour cet équipier.`
        : `Créneaux désépinglés pour cet équipier.`,
      "info",
      undoAction,
    );
  };

  return {
    handleSaveShift,
    handleDeleteShift,
    handleShiftDrop,
    handleToggleShiftLock,
    handleToggleEmployeeWeekLock,
  };
}
