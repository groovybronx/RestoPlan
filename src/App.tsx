import { useCallback, useMemo, useState } from "react";
import { AppMainContent } from "./components/AppMainContent";
import { AppOverlays } from "./components/AppOverlays";
import { AppSidebar } from "./components/AppSidebar";
import { OnboardingWizard } from "./components/OnboardingWizard";
import { PeriodToolbar } from "./components/PeriodToolbar";
import { StorageErrorBanner } from "./components/StorageErrorBanner";
import { ToastView } from "./components/ToastView";
import { DEFAULT_EMPLOYEE_LIMITS } from "./data/defaults";
import { usePlanningActions } from "./hooks/usePlanningActions";
import {
  createSlotShiftInput,
  usePlanningDerivedState,
} from "./hooks/usePlanningDerivedState";
import { useRestoPlanDb } from "./hooks/useRestoPlanDb";
import { useSettingsActions } from "./hooks/useSettingsActions";
import { useTeamActions } from "./hooks/useTeamActions";
import { useTheme } from "./hooks/useTheme";
import { useToast } from "./hooks/useToast";
import { useUndoableDb } from "./hooks/useUndoableDb";
import {
  parseImportJsonText,
  serializeDatabaseExport,
} from "./storage/importExport";
import type {
  ActiveTab,
  Employee,
  EmployeeDrawerState,
  ExpectedShiftSlot,
  PeriodMode,
  PlanningMode,
  QuickAssignModalState,
  ServiceType,
  Shift,
  ShiftModalState,
  UnderstaffedSlot,
} from "./types";
import { addDays, formatDateISO, shiftMonth } from "./utils/time";

export default function App() {
  const {
    db,
    setDb,
    isHydrated,
    needsOnboarding,
    storageError,
    dismissStorageError,
    snapshots,
    saveSnapshotNow,
    restoreSnapshot,
    removeSnapshot,
    importDatabase,
    completeOnboarding,
    loadDemoDatabase,
    resetToOnboarding,
  } = useRestoPlanDb();

  const [activeTab, setActiveTab] = useState<ActiveTab>("planning");
  const [periodMode, setPeriodMode] = useState<PeriodMode>("WEEK");
  const [planningMode, setPlanningMode] = useState<PlanningMode>("EMPLOYEE");
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());

  const [showAlertsDrawer, setShowAlertsDrawer] = useState<boolean>(false);
  const [showImportExportModal, setShowImportExportModal] =
    useState<boolean>(false);
  const [showWeekTemplatesModal, setShowWeekTemplatesModal] =
    useState<boolean>(false);
  const [pendingResetOnboarding, setPendingResetOnboarding] =
    useState<boolean>(false);

  const [shiftModal, setShiftModal] = useState<ShiftModalState | null>(null);
  const [quickAssignModal, setQuickAssignModal] =
    useState<QuickAssignModalState | null>(null);
  const [employeeDrawer, setEmployeeDrawer] =
    useState<EmployeeDrawerState | null>(null);

  const { pushUndo, undo, redo, canUndo, canRedo } = useUndoableDb(db, setDb);
  const { toast, showToast } = useToast();
  const { theme, toggleTheme } = useTheme();

  const handleUndo = useCallback((): void => {
    if (undo()) showToast("Action annulée.", "info");
    else showToast("Rien à annuler.", "info");
  }, [undo, showToast]);

  const handleRedo = useCallback((): void => {
    if (redo()) showToast("Action rétablie.", "info");
    else showToast("Rien à rétablir.", "info");
  }, [redo, showToast]);

  const undoAction = useMemo(
    () => ({ label: "Annuler", onClick: handleUndo }),
    [handleUndo],
  );

  const derived = usePlanningDerivedState({ db, periodMode, currentDate });

  const settingsActions = useSettingsActions({
    setDb,
    showToast,
    pushUndo,
    undoAction,
  });

  const team = useTeamActions({
    db,
    setDb,
    showToast,
    pushUndo,
    undoAction,
    onEmployeeSaved: () => setEmployeeDrawer(null),
  });

  const planning = usePlanningActions({
    db,
    setDb,
    showToast,
    pushUndo,
    undoAction,
    saveSnapshotNow,
    activeMonday: derived.activeMonday,
    weekDates: derived.weekDates,
    weekShifts: derived.weekShifts,
    activeServices: derived.activeServices,
    getHalfDayConfig: derived.getHalfDayConfig,
    getExpectedSlots: derived.getExpectedSlots,
    onShiftModalDone: () => setShiftModal(null),
  });

  const handleNavigate = useCallback(
    (direction: -1 | 1): void => {
      setCurrentDate((prev) => {
        if (periodMode === "DAY") return addDays(prev, direction);
        return periodMode === "WEEK"
          ? addDays(prev, direction * 7)
          : shiftMonth(prev, direction);
      });
    },
    [periodMode],
  );

  const assignEmployeeToSlot = (
    roleId: string,
    dateIso: string,
    service: ServiceType,
    employeeId: string,
    expectedShift?: ExpectedShiftSlot,
  ): void => {
    const resolvedExpected =
      expectedShift ??
      derived.analytics.understaffedSlots.find(
        (u) =>
          u.dateIso === dateIso && u.service === service && u.roleId === roleId,
      )?.expectedShifts?.[0];
    planning.handleSaveShift(
      createSlotShiftInput({
        roleId,
        dateIso,
        service,
        employeeId,
        employees: db.employees,
        rolesMap: derived.rolesMap,
        getHalfDayConfig: derived.getHalfDayConfig,
        expectedShift: resolvedExpected,
      }),
    );
  };

  const handleAssignUnassignedSlot = (
    slot: UnderstaffedSlot,
    employeeId: string,
  ): void => {
    assignEmployeeToSlot(
      slot.roleId,
      slot.dateIso,
      slot.service,
      employeeId,
      slot.expectedShifts?.[0],
    );
  };

  const handleQuickAssignEmployee = (employeeId: string): void => {
    if (!quickAssignModal) return;
    assignEmployeeToSlot(
      quickAssignModal.roleId,
      quickAssignModal.dateIso,
      quickAssignModal.service,
      employeeId,
    );
    setQuickAssignModal(null);
  };

  const handleOpenShiftModal = (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
    existingShift: Shift | null,
  ): void => {
    setShiftModal({ employeeId, dateIso, service, existingShift });
  };

  const handleOpenQuickAssignModal = (
    roleId: string,
    dateIso: string,
    service: ServiceType,
  ): void => {
    setQuickAssignModal({ roleId, dateIso, service });
  };

  const handleOpenEmployeeDetail = (employeeId: string): void => {
    setEmployeeDrawer({
      mode: "view",
      employeeId,
      initialTab: "overview",
    });
  };

  const handleEditEmployee = (employee: Employee): void => {
    setEmployeeDrawer({
      mode: "view",
      employeeId: employee.id,
      initialTab: "profile",
    });
  };

  const handleCreateEmployee = (): void => {
    setEmployeeDrawer({
      mode: "create",
      initialDraft: {
        firstName: "",
        lastName: "",
        status: "CONTRACT",
        weeklyContractHours: DEFAULT_EMPLOYEE_LIMITS.weeklyContractHours,
        maxHoursPerDay: DEFAULT_EMPLOYEE_LIMITS.maxHoursPerDay,
        maxHoursPerWeek: DEFAULT_EMPLOYEE_LIMITS.maxHoursPerWeek,
        skills: db.roles[0] ? [{ roleId: db.roles[0].id, priority: 1 }] : [],
      },
    });
  };

  const handleSelectMonthDate = (dateObj: Date): void => {
    setCurrentDate(dateObj);
    setPeriodMode("WEEK");
    setActiveTab("planning");
  };

  const handleExportJSON = (): void => {
    const blob = new Blob([serializeDatabaseExport(db)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `restoplan-export-${formatDateISO(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Export JSON téléchargé.");
  };

  const confirmReopenOnboarding = (): void => {
    setPendingResetOnboarding(false);
    void resetToOnboarding()
      .then(() => {
        showToast(
          "Assistant de configuration réouvert (snapshot de secours créé).",
          "info",
        );
      })
      .catch((error: unknown) => {
        console.error("Failed to reset database for onboarding:", error);
        showToast(
          error instanceof Error
            ? error.message
            : "Impossible de réinitialiser pour l'onboarding.",
          "error",
        );
      });
  };

  if (!isHydrated) {
    return (
      <div className="min-h-screen bg-app text-fg-muted flex items-center justify-center text-sm">
        Chargement de RestoPlan...
      </div>
    );
  }

  if (needsOnboarding) {
    return (
      <>
        {storageError && (
          <StorageErrorBanner
            message={storageError}
            onDismiss={dismissStorageError}
          />
        )}
        <OnboardingWizard
          onComplete={async (initialDb) => {
            await completeOnboarding(initialDb);
            showToast("Restaurant configuré. Bon planning !");
          }}
          onLoadDemo={async () => {
            await loadDemoDatabase();
            showToast("Données de démonstration chargées.", "info");
          }}
          onParseImportJson={parseImportJsonText}
          onImportJson={async (incoming) => {
            await importDatabase(incoming, "replace");
            showToast("Base importée avec succès.");
          }}
        />
        {toast && <ToastView toast={toast} />}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-app text-fg font-sans selection:bg-accent/20">
      <AppSidebar
        restaurantName={db.settings.restaurantName}
        operationMode={db.settings.operationMode}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {storageError && (
          <StorageErrorBanner
            message={storageError}
            onDismiss={dismissStorageError}
            onExport={handleExportJSON}
          />
        )}

        <PeriodToolbar
          activeTab={activeTab}
          restaurantName={db.settings.restaurantName}
          periodMode={periodMode}
          onPeriodModeChange={setPeriodMode}
          periodLabel={derived.periodLabel}
          activeMonday={derived.activeMonday}
          isWeekPublished={derived.isWeekPublished}
          onTogglePublishWeek={() =>
            planning.togglePublishWeek(derived.activeWeekKey)
          }
          alertCount={derived.analytics.alerts.length}
          onOpenAlerts={() => setShowAlertsDrawer(true)}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onNavigate={handleNavigate}
          onToday={() => setCurrentDate(new Date())}
          onCopyPreviousWeek={planning.handleCopyPreviousWeek}
          onFillGaps={planning.handleFillGapsWithExtras}
          onAutoPlan={planning.handleAutoPlanWeek}
          activeWeekTemplateName={derived.activeWeekTemplate.name}
          activeWeekTemplateColor={derived.activeWeekTemplate.color}
          onOpenWeekTemplates={() => setShowWeekTemplatesModal(true)}
          onOpenImportExport={() => setShowImportExportModal(true)}
          onExportJSON={handleExportJSON}
          onReopenOnboarding={() => setPendingResetOnboarding(true)}
        />

        <AppMainContent
          db={db}
          activeTab={activeTab}
          periodMode={periodMode}
          planningMode={planningMode}
          onPlanningModeChange={setPlanningMode}
          derived={derived}
          planning={planning}
          team={team}
          settingsActions={settingsActions}
          onSelectMonthDate={handleSelectMonthDate}
          onOpenShiftModal={handleOpenShiftModal}
          onOpenQuickAssignModal={handleOpenQuickAssignModal}
          onAssignUnassignedSlot={handleAssignUnassignedSlot}
          onShiftDropRejected={(reason) => showToast(reason, "error")}
          onOpenEmployeeDetail={handleOpenEmployeeDetail}
          onEditEmployee={handleEditEmployee}
          onCreateEmployee={handleCreateEmployee}
          onOpenTemplatesTab={() => setActiveTab("templates")}
          onJumpToWeek={handleSelectMonthDate}
        />
      </div>

      <AppOverlays
        db={db}
        periodMode={periodMode}
        derived={derived}
        planning={planning}
        team={team}
        settingsActions={settingsActions}
        shiftModal={shiftModal}
        onCloseShiftModal={() => setShiftModal(null)}
        quickAssignModal={quickAssignModal}
        onCloseQuickAssignModal={() => setQuickAssignModal(null)}
        onQuickAssignEmployee={handleQuickAssignEmployee}
        employeeDrawer={employeeDrawer}
        onCloseEmployeeDrawer={() => setEmployeeDrawer(null)}
        onEmployeeCopySuccess={() =>
          showToast("Planning individuel copié (prêt pour WhatsApp/SMS).")
        }
        showImportExportModal={showImportExportModal}
        onCloseImportExportModal={() => setShowImportExportModal(false)}
        showWeekTemplatesModal={showWeekTemplatesModal}
        onCloseWeekTemplatesModal={() => setShowWeekTemplatesModal(false)}
        snapshots={snapshots}
        onExportJson={handleExportJSON}
        onParseImportJson={parseImportJsonText}
        onImportDatabase={async (incoming, mode, mergeHints) => {
          await importDatabase(incoming, mode, mergeHints);
          showToast(
            mode === "replace"
              ? "Base remplacée (snapshot de secours créé)."
              : "Import fusionné par ID (snapshot de secours créé).",
          );
        }}
        onCreateSnapshot={async (reason) => {
          await saveSnapshotNow(reason);
          showToast("Snapshot local enregistré.");
        }}
        onRestoreSnapshot={async (snap) => {
          await restoreSnapshot(snap);
          showToast("Snapshot restauré.");
        }}
        onDeleteSnapshot={async (id) => {
          await removeSnapshot(id);
          showToast("Snapshot supprimé.", "info");
        }}
        showAlertsDrawer={showAlertsDrawer}
        onCloseAlertsDrawer={() => setShowAlertsDrawer(false)}
        toast={toast}
        pendingResetOnboarding={pendingResetOnboarding}
        onCancelResetOnboarding={() => setPendingResetOnboarding(false)}
        onConfirmResetOnboarding={confirmReopenOnboarding}
      />
    </div>
  );
}
