import { useState } from "react";
import type {
  Absence,
  Database,
  Employee,
  EmployeeDraft,
  RecurringUnavailability,
} from "../types";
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
  const unavailabilities = db.unavailabilities.filter(
    (u) => u.employeeId === employeeId,
  ).length;
  const name = emp ? `${emp.firstName} ${emp.lastName}` : "Cet équipier";
  return `${name} sera supprimé avec ${shifts} créneau(x), ${absences} absence(s) et ${unavailabilities} indisponibilité(s). L'action reste annulable.`;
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
    setDb((prev) => ({
      ...prev,
      absences: prev.absences.filter((a) => a.id !== absenceId),
    }));
    showToast("Absence supprimée.", "info");
  };

  const handleAddUnavailability = (
    item: Omit<RecurringUnavailability, "id">,
  ): void => {
    const created: RecurringUnavailability = {
      ...item,
      id: generateId("unav"),
    };
    setDb((prev) => ({
      ...prev,
      unavailabilities: [...prev.unavailabilities, created],
    }));
    showToast("Indisponibilité récurrente ajoutée.");
  };

  const handleDeleteUnavailability = (id: string): void => {
    setDb((prev) => ({
      ...prev,
      unavailabilities: prev.unavailabilities.filter((u) => u.id !== id),
    }));
    showToast("Indisponibilité supprimée.", "info");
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
        id: generateId(empData.status === "EXTRA" ? "ext" : "emp"),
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
      unavailabilities: prev.unavailabilities.filter(
        (u) => u.employeeId !== empId,
      ),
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
    handleAddUnavailability,
    handleDeleteUnavailability,
    handleSaveEmployee,
  };
}
