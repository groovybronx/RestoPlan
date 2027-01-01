import { useState } from "react";
import type { Absence, Database, Employee, EmployeeDraft } from "../types";
import { getEmployeeIdPrefix } from "../utils/labels";
import { generateId } from "../utils/time";
import type { ShowToast } from "./useToast";
import type { UndoControls } from "./useUndoableDb";

interface UseTeamActionsParams {
  db: Database;
  setDb: React.Dispatch<React.SetStateAction<Database>>;
  showToast: ShowToast;
  pushUndo: UndoControls["pushUndo"];
  undoAction: { label: string; onClick: () => void };
  /** Called after an employee has been created or updated. */
  onEmployeeSaved: () => void;
}

export function describeEmployeeDeletion(
  db: Database,
  employeeId: string,
): string {
  const emp = db.employees.find((e) => e.id === employeeId);
  const shifts = db.shifts.filter((s) => s.employeeId === employeeId).length;
  const absences = db.absences.filter(
    (a) => a.employeeId === employeeId,
  ).length;
  const name = emp ? `${emp.firstName} ${emp.lastName}` : "Cet équipier";
  return `${name} sera supprimé avec ${shifts} créneau(x) et ${absences} absence(s). L'action reste annulable.`;
}

export function useTeamActions({
  db,
  setDb,
  showToast,
  pushUndo,
  undoAction,
  onEmployeeSaved,
}: UseTeamActionsParams) {
  const [pendingDeleteEmployeeId, setPendingDeleteEmployeeId] = useState<
    string | null
  >(null);

  const handleAddAbsence = (absence: Omit<Absence, "id">): void => {
    const created: Absence = { ...absence, id: generateId("abs") };
    setDb((prev) => ({ ...prev, absences: [...prev.absences, created] }));
    showToast("Absence enregistrée.");
  };

  const handleDeleteAbsence = (absenceId: string): void => {
    pushUndo();
    setDb((prev) => ({
      ...prev,
      absences: prev.absences.filter((a) => a.id !== absenceId),
    }));
    showToast("Absence supprimée.", "info", undoAction);
  };

  const handleSaveEmployee = (empData: EmployeeDraft): void => {
    setDb((prev) => {
      if (empData.id) {
        return {
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === empData.id
              ? { ...e, ...empData, id: e.id, active: e.active }
              : e,
          ),
        };
      }
      const created: Employee = {
        ...empData,
        id: generateId(getEmployeeIdPrefix(empData.status)),
        active: true,
      };
      return { ...prev, employees: [...prev.employees, created] };
    });
    onEmployeeSaved();
    showToast(
      empData.id ? "Fiche équipier mise à jour." : "Nouvel équipier ajouté.",
    );
  };

  const confirmDeleteEmployee = (): void => {
    const empId = pendingDeleteEmployeeId;
    if (!empId) return;
    pushUndo();
    setDb((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.id !== empId),
      shifts: prev.shifts.filter((s) => s.employeeId !== empId),
      absences: prev.absences.filter((a) => a.employeeId !== empId),
    }));
    setPendingDeleteEmployeeId(null);
    showToast("Équipier supprimé.", "info", undoAction);
  };

  return {
    pendingDeleteEmployeeId,
    pendingDeleteDescription: pendingDeleteEmployeeId
      ? describeEmployeeDeletion(db, pendingDeleteEmployeeId)
      : null,
    requestDeleteEmployee: setPendingDeleteEmployeeId,
    cancelDeleteEmployee: (): void => setPendingDeleteEmployeeId(null),
    confirmDeleteEmployee,
    handleAddAbsence,
    handleDeleteAbsence,
    handleSaveEmployee,
  };
}
