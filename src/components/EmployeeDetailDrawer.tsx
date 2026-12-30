import {
  Calendar,
  CalendarOff,
  Printer,
  Share2,
  UserCog,
  X,
} from "lucide-react";
import { useState } from "react";
import type {
  Absence,
  Employee,
  EmployeeDraft,
  EmployeeDrawerTab,
  OperationMode,
  PeriodMode,
  Role,
  RolesMap,
  ScheduleAnalytics,
  Shift,
} from "../types";
import { Modal } from "./Modal";
import { EmployeeAbsencesTab } from "./employee-drawer/EmployeeAbsencesTab";
import { formatEmployeeScheduleText } from "./employee-drawer/employeeDrawerHelpers";
import { EmployeeOverviewTab } from "./employee-drawer/EmployeeOverviewTab";
import { EmployeeProfileForm } from "./employee-drawer/EmployeeProfileForm";

interface EmployeeDetailDrawerProps {
  mode: "create" | "view";
  initialTab?: EmployeeDrawerTab;
  employee?: Employee;
  initialDraft?: EmployeeDraft;
  roles: Role[];
  rolesMap: RolesMap;
  periodMode: PeriodMode;
  periodLabel: string;
  periodShifts: Shift[];
  absences: Absence[];
  closedDays: number[];
  analytics: ScheduleAnalytics;
  operationMode: OperationMode;
  onSaveEmployee: (employee: EmployeeDraft) => void;
  onAddAbsence: (absence: Omit<Absence, "id">) => void;
  onDeleteAbsence: (absenceId: string) => void;
  onClose: () => void;
  onCopySuccess: () => void;
}

export function EmployeeDetailDrawer({
  mode,
  initialTab = "overview",
  employee,
  initialDraft,
  roles,
  rolesMap,
  periodMode,
  periodLabel,
  periodShifts,
  absences,
  closedDays,
  analytics,
  operationMode,
  onSaveEmployee,
  onAddAbsence,
  onDeleteAbsence,
  onClose,
  onCopySuccess,
}: EmployeeDetailDrawerProps) {
  const isCreate = mode === "create";
  const [activeTab, setActiveTab] = useState<EmployeeDrawerTab>(
    isCreate ? "profile" : initialTab,
  );

  if (!isCreate && !employee) return null;

  const empShifts = employee
    ? periodShifts
        .filter((s) => s.employeeId === employee.id)
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) || a.service.localeCompare(b.service),
        )
    : [];

  const empAbsences = employee
    ? absences
        .filter((a) => a.employeeId === employee.id)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
    : [];

  const totalH = employee ? (analytics.employeeHours[employee.id] ?? 0) : 0;
  const contractH =
    employee && employee.status === "CONTRACT"
      ? Math.round(
          (employee.weeklyContractHours ?? 0) * analytics.weekFactor * 10,
        ) / 10
      : null;
  const empAlerts = employee
    ? analytics.alerts.filter((a) => a.employeeId === employee.id)
    : [];

  const handleCopyText = (): void => {
    if (!employee) return;
    const text = formatEmployeeScheduleText({
      employee,
      periodLabel,
      totalHours: totalH,
      contractHours: contractH,
      shifts: empShifts,
      rolesMap,
      operationMode,
    });
    void navigator.clipboard
      ?.writeText(text)
      .then(onCopySuccess)
      .catch((error: unknown) => {
        console.error("Failed to copy planning to clipboard:", error);
      });
  };

  const absenceBadgeCount = empAbsences.length;

  return (
    <Modal onClose={onClose} titleId="employee-drawer-title" variant="drawer">
      <div className="w-full max-w-lg bg-surface border-l border-border h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <div className="flex items-center gap-2">
              <h3
                id="employee-drawer-title"
                className="text-base font-bold text-fg"
              >
                {isCreate
                  ? "Nouvel équipier / Extra"
                  : `${employee?.firstName ?? ""} ${employee?.lastName ?? ""}`}
              </h3>
              {!isCreate && employee?.status === "EXTRA" && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                  EXTRA
                </span>
              )}
            </div>
            <p className="text-xs text-fg-muted capitalize mt-0.5">
              {isCreate
                ? "Créez la fiche, les postes et les plafonds horaires"
                : `${periodMode === "WEEK" ? "Semaine" : "Mois"} : ${periodLabel}`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Fermer"
            onClick={onClose}
            className="p-1.5 rounded-lg text-fg-muted hover:bg-hover hover:text-fg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs (view/edit mode only) */}
        {!isCreate && (
          <div className="px-5 pt-3 border-b border-border flex items-center gap-1 bg-subtle/40">
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === "overview"
                  ? "border-indigo-500 text-fg"
                  : "border-transparent text-fg-muted hover:text-fg"
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Planning
              {empAlerts.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-500/20 text-rose-800 dark:text-rose-300">
                  {empAlerts.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("profile")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === "profile"
                  ? "border-indigo-500 text-fg"
                  : "border-transparent text-fg-muted hover:text-fg"
              }`}
            >
              <UserCog className="w-3.5 h-3.5" />
              Profil & Postes
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("absences")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === "absences"
                  ? "border-indigo-500 text-fg"
                  : "border-transparent text-fg-muted hover:text-fg"
              }`}
            >
              <CalendarOff className="w-3.5 h-3.5" />
              Absences & Congés
              {absenceBadgeCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-sky-500/20 text-sky-800 dark:text-sky-300">
                  {absenceBadgeCount}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {!isCreate && activeTab === "overview" && employee && (
            <EmployeeOverviewTab
              employee={employee}
              shifts={empShifts}
              alerts={empAlerts}
              totalHours={totalH}
              contractHours={contractH}
              restDays={analytics.employeeRestDays[employee.id] ?? 0}
              rolesMap={rolesMap}
              operationMode={operationMode}
            />
          )}

          {(isCreate || activeTab === "profile") && (
            <EmployeeProfileForm
              isCreate={isCreate}
              employee={employee}
              initialDraft={initialDraft}
              roles={roles}
              rolesMap={rolesMap}
              closedDays={closedDays}
              onSaveEmployee={onSaveEmployee}
              onCancel={onClose}
            />
          )}

          {!isCreate && activeTab === "absences" && employee && (
            <EmployeeAbsencesTab
              employeeId={employee.id}
              absences={empAbsences}
              onAddAbsence={onAddAbsence}
              onDeleteAbsence={onDeleteAbsence}
            />
          )}
        </div>

        {/* Footer actions (overview mode) */}
        {!isCreate && activeTab === "overview" && (
          <div className="p-4 border-t border-border flex items-center gap-2 bg-subtle">
            <button
              onClick={handleCopyText}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
            >
              <Share2 className="w-4 h-4" />
              Copier le planning (texte)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Imprimer le planning"
              className="px-3.5 py-2.5 rounded-xl bg-muted hover:bg-hover text-fg text-xs font-semibold"
              title="Imprimer"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
