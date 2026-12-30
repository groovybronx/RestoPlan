import { useCallback, useMemo, useState } from "react";
import { AlertsDrawer } from "./components/AlertsDrawer";
import { AppSidebar } from "./components/AppSidebar";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { DayTimelineView } from "./components/DayTimelineView";
import { EmployeeDetailDrawer } from "./components/EmployeeDetailDrawer";
import { ImportExportModal } from "./components/ImportExportModal";
import { MonthOverviewView } from "./components/MonthOverviewView";
import { OnboardingWizard } from "./components/OnboardingWizard";
import { PeriodToolbar } from "./components/PeriodToolbar";
import { PlanningByEmployeeView } from "./components/PlanningByEmployeeView";
import { PlanningByRoleView } from "./components/PlanningByRoleView";
import { QuickAssignModal } from "./components/QuickAssignModal";
import { SettingsView } from "./components/SettingsView";
import { ShiftModal } from "./components/ShiftModal";
import { StatsView } from "./components/StatsView";
import { StorageErrorBanner } from "./components/StorageErrorBanner";
import { TeamView } from "./components/TeamView";
import { ToastView } from "./components/ToastView";
import { computeAnalytics } from "./domain/analytics";
import { useRestoPlanDb } from "./hooks/useRestoPlanDb";
import {
  isWeekPublishedInDb,
  usePlanningActions,
} from "./hooks/usePlanningActions";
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
  HalfDayConfig,
  PeriodMode,
  PlanningMode,
  QuickAssignModalState,
  RolesMap,
  ServiceType,
  ShiftModalState,
} from "./types";
import {
  addDays,
  DAYS,
  formatDateISO,
  getDayOfWeekIndex,
  getISOWeekKey,
  getMonthCalendarWeeks,
  getMonthDates,
  getMondayOfWeek,
  getWeekDates,
  parseISODate,
  shiftMonth,
} from "./utils/time";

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

  const rolesMap = useMemo<RolesMap>(() => {
    const map: RolesMap = {};
    for (const r of db.roles) {
      map[r.id] = r;
    }
    return map;
  }, [db.roles]);

  const salleRoles = useMemo(
    () =>
      db.roles
        .filter((r) => r.department === "SALLE")
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [db.roles],
  );

  const cuisineRoles = useMemo(
    () =>
      db.roles
        .filter((r) => r.department === "CUISINE")
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [db.roles],
  );

  const activeServices = useMemo<ServiceType[]>(
    () =>
      db.settings.operationMode === "CONTINU" ? ["MIDI"] : ["MIDI", "SOIR"],
    [db.settings.operationMode],
  );

  const getHalfDayConfig = useCallback(
    (dayOfWeek: number, service: ServiceType): HalfDayConfig =>
      db.settings.scheduleConfig.find(
        (c) => c.dayOfWeek === dayOfWeek && c.service === service,
      ) ?? {
        dayOfWeek,
        service,
        isOpen: true,
        startTime:
          service === "MIDI"
            ? db.settings.defaultMidiStart
            : db.settings.defaultSoirStart,
        endTime:
          service === "MIDI"
            ? db.settings.defaultMidiEnd
            : db.settings.defaultSoirEnd,
        requiredHeadcount: {},
      },
    [db.settings],
  );

  const activeMonday = useMemo(
    () => getMondayOfWeek(currentDate),
    [currentDate],
  );
  const weekDates = useMemo(() => getWeekDates(activeMonday), [activeMonday]);
  const monthWeeks = useMemo(
    () =>
      getMonthCalendarWeeks(currentDate.getFullYear(), currentDate.getMonth()),
    [currentDate],
  );

  const activeDateInfo = useMemo(() => {
    const dayOfWeek = getDayOfWeekIndex(currentDate);
    return {
      date: currentDate,
      iso: formatDateISO(currentDate),
      dayOfWeek,
      label: DAYS[dayOfWeek].label,
      short: DAYS[dayOfWeek].short,
      dayNum: currentDate.getDate(),
      monthShort: currentDate.toLocaleDateString("fr-FR", { month: "short" }),
    };
  }, [currentDate]);

  const periodDates = useMemo(
    () =>
      periodMode === "DAY"
        ? [activeDateInfo]
        : periodMode === "WEEK"
          ? weekDates
          : getMonthDates(currentDate.getFullYear(), currentDate.getMonth()),
    [periodMode, activeDateInfo, weekDates, currentDate],
  );

  const activeWeekKey = useMemo(
    () => getISOWeekKey(activeMonday),
    [activeMonday],
  );
  const isWeekPublished = useMemo(
    () => isWeekPublishedInDb(db, activeWeekKey),
    [db, activeWeekKey],
  );
  const lockedDateSet = useMemo(
    () => new Set(db.lockedDates ?? []),
    [db.lockedDates],
  );

  const weekShifts = useMemo(() => {
    const wSet = new Set(weekDates.map((d) => d.iso));
    return db.shifts.filter((s) => wSet.has(s.date));
  }, [db.shifts, weekDates]);

  const periodShifts = useMemo(() => {
    const pSet = new Set(periodDates.map((d) => d.iso));
    return db.shifts.filter((s) => pSet.has(s.date));
  }, [db.shifts, periodDates]);

  const { salleEmployees, cuisineEmployees } = useMemo(() => {
    const salle: Employee[] = [];
    const cuisine: Employee[] = [];
    for (const emp of db.employees) {
      if (!emp.active) continue;
      const sortedSkills = [...emp.skills].sort(
        (a, b) => a.priority - b.priority,
      );
      const primaryRole = sortedSkills[0]
        ? rolesMap[sortedSkills[0].roleId]
        : undefined;
      if (primaryRole?.department === "CUISINE") cuisine.push(emp);
      else salle.push(emp);
    }
    const sortFn = (a: Employee, b: Employee): number => {
      if (a.status !== b.status) return a.status === "CONTRACT" ? -1 : 1;
      return `${a.firstName} ${a.lastName}`.localeCompare(
        `${b.firstName} ${b.lastName}`,
      );
    };
    return {
      salleEmployees: salle.sort(sortFn),
      cuisineEmployees: cuisine.sort(sortFn),
    };
  }, [db.employees, rolesMap]);

  const analytics = useMemo(
    () =>
      computeAnalytics({
        db,
        periodMode,
        periodDates,
        periodShifts,
        weekDates,
        weekShifts,
        activeServices,
        getHalfDayConfig,
      }),
    [
      db,
      periodMode,
      periodDates,
      periodShifts,
      weekDates,
      weekShifts,
      activeServices,
      getHalfDayConfig,
    ],
  );

  const handleNavigate = (direction: -1 | 1): void => {
    setCurrentDate((prev) => {
      if (periodMode === "DAY") return addDays(prev, direction);
      return periodMode === "WEEK"
        ? addDays(prev, direction * 7)
        : shiftMonth(prev, direction);
    });
  };

  const {
    updateSettings,
    updateHalfDayConfig,
    updateHeadcount,
    updateRole,
    addShiftTemplate,
    deleteShiftTemplate,
  } = useSettingsActions({ setDb, showToast });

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
    activeMonday,
    weekDates,
    weekShifts,
    activeServices,
    getHalfDayConfig,
    onShiftModalDone: () => setShiftModal(null),
  });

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

  const handleReopenOnboarding = (): void => {
    setPendingResetOnboarding(true);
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

  const periodLabel = useMemo(() => {
    if (periodMode === "DAY") {
      return currentDate.toLocaleDateString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    }
    if (periodMode === "WEEK") {
      const start = weekDates[0].date.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short",
      });
      const end = weekDates[6].date.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      return `${start} - ${end}`;
    }
    return currentDate.toLocaleDateString("fr-FR", {
      month: "long",
      year: "numeric",
    });
  }, [periodMode, weekDates, currentDate]);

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
          periodLabel={periodLabel}
          activeMonday={activeMonday}
          isWeekPublished={isWeekPublished}
          onTogglePublishWeek={() => planning.togglePublishWeek(activeWeekKey)}
          alertCount={analytics.alerts.length}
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
          onOpenImportExport={() => setShowImportExportModal(true)}
          onExportJSON={handleExportJSON}
          onReopenOnboarding={handleReopenOnboarding}
        />

        {/* Main content */}
        <main className="flex-1 min-w-0 p-3 sm:p-4 space-y-4">
          {activeTab === "planning" && periodMode === "DAY" && (
            <DayTimelineView
              dateInfo={activeDateInfo}
              dayShifts={periodShifts}
              rolesMap={rolesMap}
              salleEmployees={salleEmployees}
              cuisineEmployees={cuisineEmployees}
              activeServices={activeServices}
              planningMode={planningMode}
              onPlanningModeChange={setPlanningMode}
              isLocked={
                isWeekPublished || lockedDateSet.has(activeDateInfo.iso)
              }
              isWeekPublished={isWeekPublished}
              onToggleLockDate={planning.toggleLockDate}
              onCellClick={(employeeId, dateIso, service, existingShift) =>
                setShiftModal({ employeeId, dateIso, service, existingShift })
              }
              onOpenEmployeeDetail={(empId) =>
                setEmployeeDrawer({
                  mode: "view",
                  employeeId: empId,
                  initialTab: "overview",
                })
              }
            />
          )}

          {activeTab === "planning" &&
            periodMode === "WEEK" &&
            planningMode === "EMPLOYEE" && (
              <PlanningByEmployeeView
                db={db}
                weekDates={weekDates}
                weekShifts={weekShifts}
                rolesMap={rolesMap}
                salleEmployees={salleEmployees}
                cuisineEmployees={cuisineEmployees}
                activeServices={activeServices}
                getHalfDayConfig={getHalfDayConfig}
                analytics={analytics}
                planningMode={planningMode}
                onPlanningModeChange={setPlanningMode}
                lockedDateSet={lockedDateSet}
                isWeekPublished={isWeekPublished}
                onToggleLockDate={planning.toggleLockDate}
                onCellClick={(employeeId, dateIso, service, existingShift) =>
                  setShiftModal({ employeeId, dateIso, service, existingShift })
                }
                onQuickAssignSlot={(roleId, dateIso, service) =>
                  setQuickAssignModal({ roleId, dateIso, service })
                }
                onAssignUnassignedSlot={(slot, employeeId) => {
                  const cfg = getHalfDayConfig(
                    getDayOfWeekIndex(parseISODate(slot.dateIso)),
                    slot.service,
                  );
                  const emp = db.employees.find((e) => e.id === employeeId);
                  planning.handleSaveShift({
                    employeeId,
                    date: slot.dateIso,
                    service: slot.service,
                    roleId: slot.roleId,
                    department: rolesMap[slot.roleId]?.department ?? "SALLE",
                    startTime: cfg.startTime,
                    endTime: cfg.endTime,
                    status: "WORKED",
                    isAutoFilledExtra: emp?.status === "EXTRA",
                  });
                }}
                onShiftDrop={planning.handleShiftDrop}
                onShiftDropRejected={(reason) => showToast(reason, "error")}
                onOpenEmployeeDetail={(empId) =>
                  setEmployeeDrawer({
                    mode: "view",
                    employeeId: empId,
                    initialTab: "overview",
                  })
                }
              />
            )}

          {activeTab === "planning" &&
            periodMode === "WEEK" &&
            planningMode === "ROLE" && (
              <PlanningByRoleView
                db={db}
                weekDates={weekDates}
                weekShifts={weekShifts}
                salleRoles={salleRoles}
                cuisineRoles={cuisineRoles}
                activeServices={activeServices}
                getHalfDayConfig={getHalfDayConfig}
                planningMode={planningMode}
                onPlanningModeChange={setPlanningMode}
                lockedDateSet={lockedDateSet}
                isWeekPublished={isWeekPublished}
                onToggleLockDate={planning.toggleLockDate}
                onQuickAssign={(roleId, dateIso, service) =>
                  setQuickAssignModal({ roleId, dateIso, service })
                }
                onEditShift={(employeeId, dateIso, service, existingShift) =>
                  setShiftModal({ employeeId, dateIso, service, existingShift })
                }
              />
            )}

          {activeTab === "planning" && periodMode === "MONTH" && (
            <MonthOverviewView
              monthWeeks={monthWeeks}
              db={db}
              activeServices={activeServices}
              getHalfDayConfig={getHalfDayConfig}
              onSelectDate={(dateObj) => {
                setCurrentDate(dateObj);
                setPeriodMode("WEEK");
              }}
            />
          )}

          {activeTab === "team" && (
            <TeamView
              employees={db.employees}
              roles={db.roles}
              rolesMap={rolesMap}
              employeeHours={analytics.employeeHours}
              onCreateEmployee={() =>
                setEmployeeDrawer({
                  mode: "create",
                  initialDraft: {
                    firstName: "",
                    lastName: "",
                    status: "CONTRACT",
                    weeklyContractHours: 35,
                    maxHoursPerDay: 10,
                    maxHoursPerWeek: 48,
                    skills: db.roles[0]
                      ? [{ roleId: db.roles[0].id, priority: 1 }]
                      : [],
                  },
                })
              }
              onEditEmployee={(emp) =>
                setEmployeeDrawer({
                  mode: "view",
                  employeeId: emp.id,
                  initialTab: "profile",
                })
              }
              onDeleteEmployee={team.requestDeleteEmployee}
              onOpenEmployeeDetail={(empId) =>
                setEmployeeDrawer({
                  mode: "view",
                  employeeId: empId,
                  initialTab: "overview",
                })
              }
            />
          )}

          {activeTab === "stats" && (
            <StatsView
              periodMode={periodMode}
              periodLabel={periodLabel}
              db={db}
              salleRoles={salleRoles}
              cuisineRoles={cuisineRoles}
              rolesMap={rolesMap}
              analytics={analytics}
              onOpenEmployeeDetail={(empId) =>
                setEmployeeDrawer({
                  mode: "view",
                  employeeId: empId,
                  initialTab: "overview",
                })
              }
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              settings={db.settings}
              days={DAYS}
              salleRoles={salleRoles}
              cuisineRoles={cuisineRoles}
              activeServices={activeServices}
              getHalfDayConfig={getHalfDayConfig}
              updateSettings={updateSettings}
              updateHalfDayConfig={updateHalfDayConfig}
              updateHeadcount={updateHeadcount}
              updateRole={updateRole}
            />
          )}
        </main>
      </div>

      {shiftModal && (
        <ShiftModal
          modal={shiftModal}
          employee={db.employees.find((e) => e.id === shiftModal.employeeId)}
          roles={db.roles}
          rolesMap={rolesMap}
          config={getHalfDayConfig(
            getDayOfWeekIndex(parseISODate(shiftModal.dateIso)),
            shiftModal.service,
          )}
          operationMode={db.settings.operationMode}
          enableMealBreak={db.settings.enableMealBreak}
          defaultBreakMinutes={db.settings.defaultBreakMinutes}
          shiftTemplates={db.shiftTemplates ?? []}
          onAddShiftTemplate={addShiftTemplate}
          onDeleteShiftTemplate={deleteShiftTemplate}
          onClose={() => setShiftModal(null)}
          onSave={planning.handleSaveShift}
          onDelete={planning.handleDeleteShift}
        />
      )}

      {quickAssignModal && (
        <QuickAssignModal
          modal={quickAssignModal}
          role={rolesMap[quickAssignModal.roleId]}
          employees={db.employees.filter((e) => e.active)}
          allShifts={db.shifts}
          absences={db.absences}
          settings={db.settings}
          config={getHalfDayConfig(
            getDayOfWeekIndex(parseISODate(quickAssignModal.dateIso)),
            quickAssignModal.service,
          )}
          operationMode={db.settings.operationMode}
          onClose={() => setQuickAssignModal(null)}
          onAssign={(empId) => {
            const cfg = getHalfDayConfig(
              getDayOfWeekIndex(parseISODate(quickAssignModal.dateIso)),
              quickAssignModal.service,
            );
            const emp = db.employees.find((e) => e.id === empId);
            planning.handleSaveShift({
              employeeId: empId,
              date: quickAssignModal.dateIso,
              service: quickAssignModal.service,
              roleId: quickAssignModal.roleId,
              department:
                rolesMap[quickAssignModal.roleId]?.department ?? "SALLE",
              startTime: cfg.startTime,
              endTime: cfg.endTime,
              status: "WORKED",
              isAutoFilledExtra: emp?.status === "EXTRA",
            });
            setQuickAssignModal(null);
          }}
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
          rolesMap={rolesMap}
          periodMode={periodMode}
          periodLabel={periodLabel}
          periodShifts={periodShifts}
          absences={db.absences}
          closedDays={[0, 1, 2, 3, 4, 5, 6].filter(
            (d) =>
              !activeServices.some((srv) => getHalfDayConfig(d, srv).isOpen),
          )}
          analytics={analytics}
          operationMode={db.settings.operationMode}
          onSaveEmployee={team.handleSaveEmployee}
          onAddAbsence={team.handleAddAbsence}
          onDeleteAbsence={team.handleDeleteAbsence}
          onClose={() => setEmployeeDrawer(null)}
          onCopySuccess={() =>
            showToast("Planning individuel copié (prêt pour WhatsApp/SMS).")
          }
        />
      )}

      {showImportExportModal && (
        <ImportExportModal
          snapshots={snapshots}
          onClose={() => setShowImportExportModal(false)}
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
        />
      )}

      {showAlertsDrawer && (
        <AlertsDrawer
          alerts={analytics.alerts}
          onClose={() => setShowAlertsDrawer(false)}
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
          description="Les créneaux existants de cette semaine seront remplacés. Un snapshot de sécurité est créé et l'action reste annulable."
          confirmLabel="Auto-planifier"
          onCancel={planning.cancelAutoPlan}
          onConfirm={planning.confirmAutoPlan}
        />
      )}

      {pendingResetOnboarding && (
        <ConfirmDialog
          title="Recommencer l'assistant de configuration ?"
          description="Les données actives seront effacées pour repartir d'une base vierge. Un snapshot de secours est automatiquement créé dans vos sauvegardes locales."
          confirmLabel="Réinitialiser"
          onCancel={() => setPendingResetOnboarding(false)}
          onConfirm={confirmReopenOnboarding}
        />
      )}
    </div>
  );
}
