import { useState } from "react";
import { validateShiftDrop } from "../domain/absences";
import type { HalfDayConfigGetter } from "../domain/analytics";
import {
  autoPlanWeek,
  copyPreviousWeekShifts,
  fillGapsWithExtras,
} from "../domain/scheduler";
import {
  applyWeekTemplateToWeek,
  createWeekTemplateFromShifts,
} from "../domain/weekTemplates";
import type {
  DateInfo,
  Database,
  ServiceType,
  Shift,
  ShiftInput,
  WeekTemplate,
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

  const handleSaveWeekTemplate = (
    name: string,
    description?: string,
  ): WeekTemplate | null => {
    const trimmed = name.trim();
    if (!trimmed) {
      showToast("Veuillez saisir un nom pour l'emploi du temps type.", "error");
      return null;
    }
    const workedShifts = weekShifts.filter((s) => s.status === "WORKED");
    if (workedShifts.length === 0) {
      showToast(
        "Aucun créneau travaillé sur cette semaine : impossible d'enregistrer un modèle vide.",
        "error",
      );
      return null;
    }
    const created = createWeekTemplateFromShifts({
      name: trimmed,
      description,
      weekShifts: workedShifts,
    });
    pushUndo();
    setDb((prev) => ({
      ...prev,
      weekTemplates: [created, ...(prev.weekTemplates ?? [])],
    }));
    showToast(
      `Modèle « ${created.name} » enregistré (${created.shifts.length} créneaux).`,
      "success",
      undoAction,
    );
    return created;
  };

  const handleRenameWeekTemplate = (
    templateId: string,
    name: string,
    description?: string,
  ): boolean => {
    const trimmed = name.trim();
    if (!trimmed) {
      showToast("Le nom du modèle ne peut pas être vide.", "error");
      return false;
    }
    const trimmedDesc = description?.trim();
    pushUndo();
    setDb((prev) => ({
      ...prev,
      weekTemplates: (prev.weekTemplates ?? []).map((tpl) => {
        if (tpl.id !== templateId) return tpl;
        const updated: WeekTemplate = {
          ...tpl,
          name: trimmed,
        };
        if (trimmedDesc) {
          updated.description = trimmedDesc;
        } else {
          delete updated.description;
        }
        return updated;
      }),
    }));
    showToast(`Modèle renommé en « ${trimmed} ».`, "success", undoAction);
    return true;
  };

  const handleDeleteWeekTemplate = (templateId: string): void => {
    const existing = (db.weekTemplates ?? []).find((t) => t.id === templateId);
    pushUndo();
    setDb((prev) => ({
      ...prev,
      weekTemplates: (prev.weekTemplates ?? []).filter(
        (t) => t.id !== templateId,
      ),
    }));
    showToast(
      existing
        ? `Modèle « ${existing.name} » supprimé.`
        : "Modèle de semaine supprimé.",
      "info",
      undoAction,
    );
  };

  const handleApplyWeekTemplate = async (
    template: WeekTemplate,
  ): Promise<boolean> => {
    if (!ensureWeekUnlocked()) return false;
    if (weekDates.some((d) => isDateLockedInDb(db, d.iso))) {
      showToast(
        "Déverrouillez les journées de la semaine avant d'appliquer un modèle.",
        "error",
      );
      return false;
    }

    try {
      await saveSnapshotNow(`Sauvegarde auto avant modèle "${template.name}"`);
    } catch (error) {
      console.error("Snapshot before applying week template failed:", error);
      showToast(
        "Sauvegarde de sécurité impossible : application du modèle annulée.",
        "error",
      );
      return false;
    }

    const result = applyWeekTemplateToWeek({
      template,
      db,
      activeMonday,
      weekDates,
      activeServices,
      getHalfDayConfig,
    });

    pushUndo();
    setDb((prev) => ({
      ...prev,
      shifts: result.shifts,
    }));

    const parts: string[] = [
      `Modèle « ${template.name} » appliqué (${result.preview.plannedShifts.length} créneau${result.preview.plannedShifts.length > 1 ? "x" : ""})`,
    ];
    if (result.preview.totalMissingPositions > 0) {
      parts.push(
        `${result.preview.totalMissingPositions} poste${result.preview.totalMissingPositions > 1 ? "s" : ""} à pourvoir`,
      );
    }
    if (result.preview.skippedAbsences.length > 0) {
      parts.push(
        `${result.preview.skippedAbsences.length} absence${result.preview.skippedAbsences.length > 1 ? "s" : ""} respectée${result.preview.skippedAbsences.length > 1 ? "s" : ""}`,
      );
    }
    showToast(`${parts.join(" · ")}.`, "success", undoAction);
    return true;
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

  return {
    pendingAutoPlan,
    cancelAutoPlan: (): void => setPendingAutoPlan(false),
    confirmAutoPlan,
    handleCopyPreviousWeek,
    handleSaveShift,
    handleDeleteShift,
    handleFillGapsWithExtras,
    handleAutoPlanWeek,
    handleSaveWeekTemplate,
    handleRenameWeekTemplate,
    handleDeleteWeekTemplate,
    handleApplyWeekTemplate,
    handleShiftDrop,
    toggleLockDate,
    togglePublishWeek,
  };
}
