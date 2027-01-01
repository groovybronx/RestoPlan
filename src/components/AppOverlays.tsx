import { lazy, Suspense } from "react";
import type { PlanningDerivedState } from "../hooks/usePlanningDerivedState";
import {
  isDateLockedInDb,
  type usePlanningActions,
} from "../hooks/usePlanningActions";
import type { useSettingsActions } from "../hooks/useSettingsActions";
import type { useTeamActions } from "../hooks/useTeamActions";
import type {
  Database,
  DatabaseSnapshot,
  EmployeeDrawerState,
  ImportMergeHints,
  ImportMode,
  ParseImportOutcome,
  PeriodMode,
  QuickAssignModalState,
  ShiftModalState,
  ToastState,
} from "../types";
import { getDayOfWeekIndex, parseISODate } from "../utils/time";
import { AlertsDrawer } from "./AlertsDrawer";
import { ConfirmDialog } from "./ConfirmDialog";
import { QuickAssignModal } from "./QuickAssignModal";
import { ToastView } from "./ToastView";

const EmployeeDetailDrawer = lazy(() =>
  import("./EmployeeDetailDrawer").then((m) => ({
    default: m.EmployeeDetailDrawer,
  })),
);
const ImportExportModal = lazy(() =>
  import("./ImportExportModal").then((m) => ({
    default: m.ImportExportModal,
  })),
);
const ShiftModal = lazy(() =>
  import("./ShiftModal").then((m) => ({ default: m.ShiftModal })),
);
const WeekTemplatesModal = lazy(() =>
  import("./WeekTemplatesModal").then((m) => ({
    default: m.WeekTemplatesModal,
  })),
);

type PlanningActions = ReturnType<typeof usePlanningActions>;
type TeamActions = ReturnType<typeof useTeamActions>;
type SettingsActions = ReturnType<typeof useSettingsActions>;

export interface AppOverlaysProps {
  db: Database;
  periodMode: PeriodMode;
  derived: PlanningDerivedState;
  planning: PlanningActions;
  team: TeamActions;
  settingsActions: SettingsActions;
  shiftModal: ShiftModalState | null;
  onCloseShiftModal: () => void;
  quickAssignModal: QuickAssignModalState | null;
  onCloseQuickAssignModal: () => void;
  onQuickAssignEmployee: (employeeId: string) => void;
  employeeDrawer: EmployeeDrawerState | null;
  onCloseEmployeeDrawer: () => void;
  onEmployeeCopySuccess: () => void;
  showImportExportModal: boolean;
  onCloseImportExportModal: () => void;
  showWeekTemplatesModal: boolean;
  onCloseWeekTemplatesModal: () => void;
  snapshots: DatabaseSnapshot[];
  onExportJson: () => void;
  onParseImportJson: (text: string) => ParseImportOutcome;
  onImportDatabase: (
    incoming: Database,
    mode: ImportMode,
    mergeHints?: ImportMergeHints,
  ) => Promise<void>;
  onCreateSnapshot: (reason: string) => Promise<void>;
  onRestoreSnapshot: (snapshot: DatabaseSnapshot) => Promise<void>;
  onDeleteSnapshot: (snapshotId: string) => Promise<void>;
  showAlertsDrawer: boolean;
  onCloseAlertsDrawer: () => void;
  toast: ToastState | null;
  pendingResetOnboarding: boolean;
  onCancelResetOnboarding: () => void;
  onConfirmResetOnboarding: () => void;
}

export function AppOverlays({
  db,
  periodMode,
  derived,
  planning,
  team,
  settingsActions,
  shiftModal,
  onCloseShiftModal,
  quickAssignModal,
  onCloseQuickAssignModal,
  onQuickAssignEmployee,
  employeeDrawer,
  onCloseEmployeeDrawer,
  onEmployeeCopySuccess,
  showImportExportModal,
  onCloseImportExportModal,
  showWeekTemplatesModal,
  onCloseWeekTemplatesModal,
  snapshots,
  onExportJson,
  onParseImportJson,
  onImportDatabase,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  showAlertsDrawer,
  onCloseAlertsDrawer,
  toast,
  pendingResetOnboarding,
  onCancelResetOnboarding,
  onConfirmResetOnboarding,
}: AppOverlaysProps) {
  return (
    <Suspense fallback={null}>
      {shiftModal && (
        <ShiftModal
          modal={shiftModal}
          employee={db.employees.find((e) => e.id === shiftModal.employeeId)}
          roles={db.roles}
          rolesMap={derived.rolesMap}
          config={derived.getHalfDayConfig(
            getDayOfWeekIndex(parseISODate(shiftModal.dateIso)),
            shiftModal.service,
          )}
          operationMode={db.settings.operationMode}
          enableMealBreak={db.settings.enableMealBreak}
          defaultBreakMinutes={db.settings.defaultBreakMinutes}
          shiftTemplates={db.shiftTemplates ?? []}
          onAddShiftTemplate={settingsActions.addShiftTemplate}
          onDeleteShiftTemplate={settingsActions.deleteShiftTemplate}
          onClose={onCloseShiftModal}
          onSave={planning.handleSaveShift}
          onDelete={planning.handleDeleteShift}
        />
      )}

      {quickAssignModal && (
        <QuickAssignModal
          modal={quickAssignModal}
          role={derived.rolesMap[quickAssignModal.roleId]}
          employees={db.employees.filter((e) => e.active)}
          allShifts={db.shifts}
          absences={db.absences}
          settings={db.settings}
          config={derived.getHalfDayConfig(
            getDayOfWeekIndex(parseISODate(quickAssignModal.dateIso)),
            quickAssignModal.service,
          )}
          operationMode={db.settings.operationMode}
          onClose={onCloseQuickAssignModal}
          onAssign={onQuickAssignEmployee}
        />
      )}

      {employeeDrawer && (
        <EmployeeDetailDrawer
          key={
            employeeDrawer.mode === "create"
              ? "create"
              : `${employeeDrawer.employeeId}:${employeeDrawer.initialTab ?? "overview"}`
          }
          mode={employeeDrawer.mode}
          initialTab={
            employeeDrawer.mode === "view"
              ? employeeDrawer.initialTab
              : "profile"
          }
          employee={
            employeeDrawer.mode === "view"
              ? db.employees.find((e) => e.id === employeeDrawer.employeeId)
              : undefined
          }
          initialDraft={
            employeeDrawer.mode === "create"
              ? employeeDrawer.initialDraft
              : undefined
          }
          roles={db.roles}
          rolesMap={derived.rolesMap}
          periodMode={periodMode}
          periodLabel={derived.periodLabel}
          weekDates={derived.weekDates}
          monthWeeks={derived.monthWeeks}
          periodShifts={derived.periodShifts}
          absences={db.absences}
          closedDays={derived.closedDays}
          analytics={derived.analytics}
          operationMode={db.settings.operationMode}
          activeServices={derived.activeServices}
          defaultMidiStart={db.settings.defaultMidiStart}
          defaultMidiEnd={db.settings.defaultMidiEnd}
          defaultSoirStart={db.settings.defaultSoirStart}
          defaultSoirEnd={db.settings.defaultSoirEnd}
          onSaveEmployee={team.handleSaveEmployee}
          onSaveFixedSchedule={planning.handleSaveEmployeeFixedSchedule}
          onCaptureFixedSchedule={planning.handleCaptureEmployeeFixedSchedule}
          onApplyFixedSchedule={planning.handleApplyEmployeeFixedSchedule}
          onAddAbsence={team.handleAddAbsence}
          onDeleteAbsence={team.handleDeleteAbsence}
          onClose={onCloseEmployeeDrawer}
          onCopySuccess={onEmployeeCopySuccess}
        />
      )}

      {showImportExportModal && (
        <ImportExportModal
          snapshots={snapshots}
          onClose={onCloseImportExportModal}
          onExportJson={onExportJson}
          onParseImportJson={onParseImportJson}
          onImportDatabase={onImportDatabase}
          onCreateSnapshot={onCreateSnapshot}
          onRestoreSnapshot={onRestoreSnapshot}
          onDeleteSnapshot={onDeleteSnapshot}
        />
      )}

      {showWeekTemplatesModal && (
        <WeekTemplatesModal
          db={db}
          activeMonday={derived.activeMonday}
          weekDates={derived.weekDates}
          weekShifts={derived.weekShifts}
          periodLabel={derived.periodLabel}
          activeServices={derived.activeServices}
          rolesMap={derived.rolesMap}
          isWeekPublished={derived.isWeekPublished}
          hasLockedDates={derived.weekDates.some((d) =>
            isDateLockedInDb(db, d.iso),
          )}
          getHalfDayConfig={derived.getHalfDayConfig}
          onSaveTemplate={planning.handleSaveWeekTemplate}
          onRenameTemplate={planning.handleRenameWeekTemplate}
          onDeleteTemplate={planning.handleDeleteWeekTemplate}
          onApplyTemplate={planning.handleApplyWeekTemplate}
          onClose={onCloseWeekTemplatesModal}
        />
      )}

      {showAlertsDrawer && (
        <AlertsDrawer
          alerts={derived.analytics.alerts}
          onClose={onCloseAlertsDrawer}
          enableDailyRestRule={db.settings.enableDailyRestRule}
          minDailyRestHours={db.settings.minDailyRestHours}
          enableDailyAmplitudeRule={db.settings.enableDailyAmplitudeRule}
          maxDailyAmplitudeHours={db.settings.maxDailyAmplitudeHours}
          minWeeklyRestDays={db.settings.minWeeklyRestDays}
        />
      )}

      {toast && <ToastView toast={toast} />}

      {team.pendingDeleteEmployeeId && team.pendingDeleteDescription && (
        <ConfirmDialog
          title="Supprimer cet équipier ?"
          description={team.pendingDeleteDescription}
          confirmLabel="Supprimer"
          onCancel={team.cancelDeleteEmployee}
          onConfirm={team.confirmDeleteEmployee}
        />
      )}

      {planning.pendingAutoPlan && (
        <ConfirmDialog
          title="Remplacer le planning de la semaine ?"
          description="Les créneaux existants non épinglés de cette semaine seront remplacés. Un snapshot de sécurité est créé et l'action reste annulable."
          confirmLabel="Auto-planifier"
          onCancel={planning.cancelAutoPlan}
          onConfirm={planning.confirmAutoPlan}
        />
      )}

      {planning.pendingCopyPreviousWeek && (
        <ConfirmDialog
          title="Copier la semaine précédente ?"
          description="Les créneaux existants non épinglés de cette semaine seront remplacés par ceux de la semaine précédente. Un snapshot de sécurité est créé et l'action reste annulable."
          confirmLabel="Copier"
          onCancel={planning.cancelCopyPreviousWeek}
          onConfirm={planning.confirmCopyPreviousWeek}
        />
      )}

      {planning.pendingFixedScheduleApply && (
        <ConfirmDialog
          title={`Appliquer le planning fixe (${planning.pendingFixedScheduleApply.label}) ?`}
          description={[
            `${planning.pendingFixedScheduleApply.preview.toInsert.length} créneau${planning.pendingFixedScheduleApply.preview.toInsert.length > 1 ? "x" : ""} sera${planning.pendingFixedScheduleApply.preview.toInsert.length > 1 ? "ont" : ""} appliqué${planning.pendingFixedScheduleApply.preview.toInsert.length > 1 ? "s" : ""}.`,
            planning.pendingFixedScheduleApply.preview.replacedShiftIds.length >
            0
              ? `${planning.pendingFixedScheduleApply.preview.replacedShiftIds.length} créneau${planning.pendingFixedScheduleApply.preview.replacedShiftIds.length > 1 ? "x" : ""} existant${planning.pendingFixedScheduleApply.preview.replacedShiftIds.length > 1 ? "s" : ""} (Travaillé/Repos) sera${planning.pendingFixedScheduleApply.preview.replacedShiftIds.length > 1 ? "ont" : ""} remplacé${planning.pendingFixedScheduleApply.preview.replacedShiftIds.length > 1 ? "s" : ""}.`
              : null,
            planning.pendingFixedScheduleApply.preview.conflicts.length > 0
              ? `${planning.pendingFixedScheduleApply.preview.conflicts.length} conflit${planning.pendingFixedScheduleApply.preview.conflicts.length > 1 ? "s" : ""} ignoré${planning.pendingFixedScheduleApply.preview.conflicts.length > 1 ? "s" : ""} : ${planning.pendingFixedScheduleApply.preview.conflicts
                  .slice(0, 3)
                  .map((c) => `${c.dateIso} ${c.service} (${c.detail})`)
                  .join(
                    ", ",
                  )}${planning.pendingFixedScheduleApply.preview.conflicts.length > 3 ? "…" : ""}.`
              : null,
          ]
            .filter(Boolean)
            .join(" ")}
          confirmLabel="Appliquer"
          onCancel={planning.cancelFixedScheduleApply}
          onConfirm={planning.confirmFixedScheduleApply}
        />
      )}

      {pendingResetOnboarding && (
        <ConfirmDialog
          title="Recommencer l'assistant de configuration ?"
          description="Les données actives seront effacées pour repartir d'une base vierge. Un snapshot de secours est automatiquement créé dans vos sauvegardes locales."
          confirmLabel="Réinitialiser"
          onCancel={onCancelResetOnboarding}
          onConfirm={onConfirmResetOnboarding}
        />
      )}
    </Suspense>
  );
}
