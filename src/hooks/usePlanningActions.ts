import { useEffect, useRef, useState } from "react";
import { validateShiftDrop } from "../domain/absences";
import type {
  ExpectedSlotsGetter,
  HalfDayConfigGetter,
} from "../domain/analytics";
import {
  applyFixedScheduleToShifts,
  captureEmployeeFixedSchedule,
  type FixedSchedulePreview,
  previewFixedScheduleApplication,
} from "../domain/fixedSchedule";
import {
  autoPlanWeekWithSummary,
  copyPreviousWeekShifts,
  fillGapsWithExtras,
} from "../domain/scheduler";
import {
  applyWeekTemplateToWeek,
  createWeekTemplateFromShifts,
  resolveTemplateForWeek,
  TEMPLATE_COLOR_PALETTE,
} from "../domain/weekTemplates";
import type {
  DateInfo,
  Database,
  EmployeeFixedSchedule,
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
  getExpectedSlots: ExpectedSlotsGetter;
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
  getExpectedSlots,
  onShiftModalDone,
}: UsePlanningActionsParams) {
  const [pendingAutoPlan, setPendingAutoPlan] = useState<boolean>(false);
  const [pendingCopyPreviousWeek, setPendingCopyPreviousWeek] =
    useState<boolean>(false);
  const [pendingFixedScheduleApply, setPendingFixedScheduleApply] = useState<{
    preview: FixedSchedulePreview;
    label: string;
  } | null>(null);
  const dbRef = useRef<Database>(db);
  useEffect(() => {
    dbRef.current = db;
  }, [db]);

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

  const applyTemplateAssignments = (
    assignments: Record<string, string> | undefined,
    weekKeys: readonly string[],
    template: Pick<WeekTemplate, "id" | "isDefault"> | null,
  ): Record<string, string> => {
    const next = { ...(assignments ?? {}) };
    for (const wk of weekKeys) {
      if (!template || template.isDefault) {
        delete next[wk];
      } else {
        next[wk] = template.id;
      }
    }
    return next;
  };

  const runCopyPreviousWeek = async (): Promise<void> => {
    const saved = await saveSafetySnapshot(
      "Sauvegarde auto avant copie semaine précédente",
      "Sauvegarde de sécurité impossible : copie annulée.",
      "Snapshot before copy previous week failed:",
    );
    if (!saved) return;
    const latestDb = dbRef.current;
    const result = copyPreviousWeekShifts(latestDb, activeMonday, weekDates);
    if (result.copiedCount === 0) {
      showToast("Aucun créneau trouvé sur la semaine précédente.", "info");
      return;
    }
    pushUndo();
    setDb((prev) => ({
      ...prev,
      shifts: copyPreviousWeekShifts(prev, activeMonday, weekDates).shifts,
    }));
    showToast(
      `${result.copiedCount} créneaux copiés depuis la semaine précédente.`,
      "success",
      undoAction,
    );
  };

  const handleCopyPreviousWeek = (): void => {
    if (
      !ensureWeekEditable(
        "Une ou plusieurs journées de cette semaine sont verrouillées.",
      )
    ) {
      return;
    }
    if (weekShifts.length > 0) {
      setPendingCopyPreviousWeek(true);
      return;
    }
    void runCopyPreviousWeek();
  };

  const confirmCopyPreviousWeek = (): void => {
    setPendingCopyPreviousWeek(false);
    void runCopyPreviousWeek();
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
    if (
      !ensureWeekEditable(
        "Déverrouillez les journées avant de combler avec les Extras.",
      )
    ) {
      return;
    }
    const result = fillGapsWithExtras(
      db,
      activeMonday,
      weekDates,
      activeServices,
      getHalfDayConfig,
      getExpectedSlots,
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
    const saved = await saveSafetySnapshot(
      "Sauvegarde auto avant auto-planification",
      "Sauvegarde de sécurité impossible : auto-planification annulée.",
      "Snapshot before auto-plan failed:",
    );
    if (!saved) return;
    pushUndo();
    const latestDb = dbRef.current;
    const result = autoPlanWeekWithSummary(
      latestDb,
      activeMonday,
      weekDates,
      activeServices,
      getHalfDayConfig,
      getExpectedSlots,
    );
    setDb((prev) => ({
      ...prev,
      shifts:
        prev === latestDb
          ? result.shifts
          : autoPlanWeekWithSummary(
              prev,
              activeMonday,
              weekDates,
              activeServices,
              getHalfDayConfig,
              getExpectedSlots,
            ).shifts,
    }));
    const parts = [
      "Semaine auto-planifiée (Contrats prioritaires puis Extras).",
    ];
    if (result.injectedFixedCount > 0) {
      parts.push(
        `${result.injectedFixedCount} créneau${result.injectedFixedCount > 1 ? "x" : ""} fixe${result.injectedFixedCount > 1 ? "s" : ""} injecté${result.injectedFixedCount > 1 ? "s" : ""}.`,
      );
    }
    if (result.skippedFixedConflicts > 0) {
      parts.push(
        `${result.skippedFixedConflicts} conflit${result.skippedFixedConflicts > 1 ? "s" : ""} ignoré${result.skippedFixedConflicts > 1 ? "s" : ""} (absence/fermé).`,
      );
    }
    showToast(parts.join(" "), "success", undoAction);
  };

  const handleAutoPlanWeek = (): void => {
    if (
      !ensureWeekEditable(
        "Déverrouillez les journées avant de lancer l'auto-planification.",
      )
    ) {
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
    const colorIdx =
      (db.weekTemplates ?? []).length % TEMPLATE_COLOR_PALETTE.length;
    const created = createWeekTemplateFromShifts({
      name: trimmed,
      description,
      color: TEMPLATE_COLOR_PALETTE[colorIdx],
      weekShifts: workedShifts,
      settings: db.settings,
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

  const handleUpsertWeekTemplate = (template: WeekTemplate): void => {
    pushUndo();
    setDb((prev) => {
      const list = prev.weekTemplates ?? [];
      const exists = list.some((t) => t.id === template.id);
      const nextList = exists
        ? list.map((t) => (t.id === template.id ? template : t))
        : [template, ...list];
      return { ...prev, weekTemplates: nextList };
    });
  };

  const handleSetDefaultWeekTemplate = (templateId: string): void => {
    const target = (db.weekTemplates ?? []).find((t) => t.id === templateId);
    if (!target) return;
    pushUndo();
    setDb((prev) => ({
      ...prev,
      weekTemplates: (prev.weekTemplates ?? []).map((t) => ({
        ...t,
        isDefault: t.id === templateId,
      })),
    }));
    showToast(
      `« ${target.name} » défini comme modèle par défaut.`,
      "success",
      undoAction,
    );
  };

  const handleDuplicateWeekTemplate = (
    templateId: string,
  ): WeekTemplate | null => {
    const source = (db.weekTemplates ?? []).find((t) => t.id === templateId);
    if (!source) return null;
    const colorIdx =
      (db.weekTemplates ?? []).length % TEMPLATE_COLOR_PALETTE.length;
    const copy: WeekTemplate = {
      ...structuredClone(source),
      id: generateId("wtpl"),
      name: `${source.name} (copie)`,
      color: TEMPLATE_COLOR_PALETTE[colorIdx],
      isDefault: false,
      createdAt: new Date().toISOString(),
      shifts: source.shifts.map((s) => ({ ...s, id: generateId("wtsh") })),
    };
    pushUndo();
    setDb((prev) => ({
      ...prev,
      weekTemplates: [copy, ...(prev.weekTemplates ?? [])],
    }));
    showToast(`Modèle « ${copy.name} » dupliqué.`, "success", undoAction);
    return copy;
  };

  const handleAssignWeekTemplate = (
    weekKeys: string[],
    templateId: string | null,
  ): void => {
    if (weekKeys.length === 0) return;
    const publishedSet = new Set(db.publishedWeeks ?? []);
    const editableWeeks = weekKeys.filter((wk) => !publishedSet.has(wk));
    if (editableWeeks.length === 0) {
      showToast(
        "Toutes les semaines sélectionnées sont publiées et verrouillées.",
        "error",
      );
      return;
    }
    const targetTpl = templateId
      ? (db.weekTemplates ?? []).find((t) => t.id === templateId)
      : null;

    pushUndo();
    setDb((prev) => ({
      ...prev,
      weekTemplateAssignments: applyTemplateAssignments(
        prev.weekTemplateAssignments,
        editableWeeks,
        targetTpl ?? null,
      ),
    }));

    const skippedPublished = weekKeys.length - editableWeeks.length;
    const label = targetTpl ? `« ${targetTpl.name} »` : "Modèle par défaut";
    const suffix =
      skippedPublished > 0
        ? ` (${skippedPublished} semaine${skippedPublished > 1 ? "s" : ""} publiée${skippedPublished > 1 ? "s" : ""} ignorée${skippedPublished > 1 ? "s" : ""})`
        : "";
    showToast(
      `${label} attribué à ${editableWeeks.length} semaine${editableWeeks.length > 1 ? "s" : ""}${suffix}.`,
      "success",
      undoAction,
    );
  };

  const handleDeleteWeekTemplate = (templateId: string): void => {
    const existing = (db.weekTemplates ?? []).find((t) => t.id === templateId);
    if (existing?.isDefault) {
      showToast(
        "Impossible de supprimer le modèle par défaut. Définissez d'abord un autre modèle par défaut.",
        "error",
      );
      return;
    }
    pushUndo();
    setDb((prev) => {
      const nextAssignments = { ...(prev.weekTemplateAssignments ?? {}) };
      for (const [wk, tplId] of Object.entries(nextAssignments)) {
        if (tplId === templateId) delete nextAssignments[wk];
      }
      return {
        ...prev,
        weekTemplates: (prev.weekTemplates ?? []).filter(
          (t) => t.id !== templateId,
        ),
        weekTemplateAssignments: nextAssignments,
      };
    });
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
    if (
      !ensureWeekEditable(
        "Déverrouillez les journées de la semaine avant d'appliquer un modèle.",
      )
    ) {
      return false;
    }

    const saved = await saveSafetySnapshot(
      `Sauvegarde auto avant modèle "${template.name}"`,
      "Sauvegarde de sécurité impossible : application du modèle annulée.",
      "Snapshot before applying week template failed:",
    );
    if (!saved) return false;

    const latestDb = dbRef.current;
    const result = applyWeekTemplateToWeek({
      template,
      db: latestDb,
      activeMonday,
      weekDates,
      activeServices,
    });

    pushUndo();
    setDb((prev) => {
      const nextShifts =
        prev === latestDb
          ? result.shifts
          : applyWeekTemplateToWeek({
              template,
              db: prev,
              activeMonday,
              weekDates,
              activeServices,
            }).shifts;
      return {
        ...prev,
        shifts: nextShifts,
        weekTemplateAssignments: applyTemplateAssignments(
          prev.weekTemplateAssignments,
          [activeWeekKey],
          template,
        ),
      };
    });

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

  const handleSaveEmployeeFixedSchedule = (
    employeeId: string,
    schedule: EmployeeFixedSchedule,
  ): void => {
    pushUndo();
    setDb((prev) => ({
      ...prev,
      employees: prev.employees.map((e) =>
        e.id === employeeId ? { ...e, fixedSchedule: schedule } : e,
      ),
    }));
    showToast("Planning fixe enregistré.", "success", undoAction);
  };

  const handleCaptureEmployeeFixedSchedule = (employeeId: string): void => {
    const emp = db.employees.find((e) => e.id === employeeId);
    if (!emp) return;
    const weekDateSet = new Set(weekDates.map((d) => d.iso));
    const schedule = captureEmployeeFixedSchedule(
      db.shifts,
      weekDateSet,
      employeeId,
      emp.fixedSchedule?.autoApplyOnAutoSchedule ?? false,
    );
    pushUndo();
    setDb((prev) => ({
      ...prev,
      employees: prev.employees.map((e) =>
        e.id === employeeId ? { ...e, fixedSchedule: schedule } : e,
      ),
    }));
    showToast(
      `${schedule.shifts.length} créneau${schedule.shifts.length > 1 ? "x" : ""} enregistré${schedule.shifts.length > 1 ? "s" : ""} comme planning fixe.`,
      "success",
      undoAction,
    );
  };

  const commitFixedSchedulePreview = (
    preview: FixedSchedulePreview,
    label: string,
  ): void => {
    pushUndo();
    setDb((prev) => ({
      ...prev,
      shifts: applyFixedScheduleToShifts(prev.shifts, preview),
    }));
    const parts = [
      `Planning fixe appliqué (${label}) : ${preview.toInsert.length} créneau${preview.toInsert.length > 1 ? "x" : ""}.`,
    ];
    if (preview.conflicts.length > 0) {
      parts.push(
        `${preview.conflicts.length} conflit${preview.conflicts.length > 1 ? "s" : ""} ignoré${preview.conflicts.length > 1 ? "s" : ""}.`,
      );
    }
    showToast(parts.join(" "), "success", undoAction);
  };

  const handleApplyEmployeeFixedSchedule = (
    employeeId: string,
    lockApplied: boolean,
  ): void => {
    if (
      !ensureWeekEditable(
        "Une ou plusieurs journées de cette semaine sont verrouillées.",
      )
    ) {
      return;
    }
    const emp = db.employees.find((e) => e.id === employeeId);
    if (!emp?.fixedSchedule || emp.fixedSchedule.shifts.length === 0) {
      showToast("Aucun planning fixe défini pour cet équipier.", "info");
      return;
    }
    const preview = previewFixedScheduleApplication({
      db,
      employeeIds: [employeeId],
      weekDates,
      activeMonday,
      activeServices,
      getHalfDayConfig,
      lockAppliedShifts: lockApplied,
    });
    const label = `${emp.firstName} ${emp.lastName}`;
    if (preview.conflicts.length > 0 || preview.replacedShiftIds.length > 0) {
      setPendingFixedScheduleApply({ preview, label });
      return;
    }
    commitFixedSchedulePreview(preview, label);
  };

  const confirmFixedScheduleApply = (): void => {
    if (!pendingFixedScheduleApply) return;
    const { preview, label } = pendingFixedScheduleApply;
    setPendingFixedScheduleApply(null);
    commitFixedSchedulePreview(preview, label);
  };

  return {
    pendingAutoPlan,
    cancelAutoPlan: (): void => setPendingAutoPlan(false),
    confirmAutoPlan,
    pendingCopyPreviousWeek,
    cancelCopyPreviousWeek: (): void => setPendingCopyPreviousWeek(false),
    confirmCopyPreviousWeek,
    pendingFixedScheduleApply,
    cancelFixedScheduleApply: (): void => setPendingFixedScheduleApply(null),
    confirmFixedScheduleApply,
    handleCopyPreviousWeek,
    handleSaveShift,
    handleDeleteShift,
    handleFillGapsWithExtras,
    handleAutoPlanWeek,
    handleSaveWeekTemplate,
    handleUpsertWeekTemplate,
    handleSetDefaultWeekTemplate,
    handleDuplicateWeekTemplate,
    handleAssignWeekTemplate,
    handleRenameWeekTemplate,
    handleDeleteWeekTemplate,
    handleApplyWeekTemplate,
    handleShiftDrop,
    handleToggleShiftLock,
    handleToggleEmployeeWeekLock,
    handleSaveEmployeeFixedSchedule,
    handleCaptureEmployeeFixedSchedule,
    handleApplyEmployeeFixedSchedule,
    toggleLockDate,
    togglePublishWeek,
  };
}
