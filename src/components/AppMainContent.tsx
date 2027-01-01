import type { PlanningDerivedState } from "../hooks/usePlanningDerivedState";
import type { usePlanningActions } from "../hooks/usePlanningActions";
import type { useSettingsActions } from "../hooks/useSettingsActions";
import type { useTeamActions } from "../hooks/useTeamActions";
import type {
  ActiveTab,
  Database,
  Employee,
  PeriodMode,
  PlanningMode,
  ServiceType,
  Shift,
  UnderstaffedSlot,
} from "../types";
import { DAYS } from "../utils/time";
import { DayTimelineView } from "./DayTimelineView";
import { MonthOverviewView } from "./MonthOverviewView";
import { PlanningByEmployeeView } from "./PlanningByEmployeeView";
import { PlanningByRoleView } from "./PlanningByRoleView";
import { SettingsView } from "./SettingsView";
import { StatsView } from "./StatsView";
import { TeamView } from "./TeamView";
import { TemplatesAndSeasonsView } from "./templates/TemplatesAndSeasonsView";

type PlanningActions = ReturnType<typeof usePlanningActions>;
type TeamActions = ReturnType<typeof useTeamActions>;
type SettingsActions = ReturnType<typeof useSettingsActions>;

export interface AppMainContentProps {
  db: Database;
  activeTab: ActiveTab;
  periodMode: PeriodMode;
  planningMode: PlanningMode;
  onPlanningModeChange: (mode: PlanningMode) => void;
  derived: PlanningDerivedState;
  planning: PlanningActions;
  team: TeamActions;
  settingsActions: SettingsActions;
  onSelectMonthDate: (date: Date) => void;
  onOpenShiftModal: (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
    existingShift: Shift | null,
  ) => void;
  onOpenQuickAssignModal: (
    roleId: string,
    dateIso: string,
    service: ServiceType,
  ) => void;
  onAssignUnassignedSlot: (slot: UnderstaffedSlot, employeeId: string) => void;
  onShiftDropRejected: (reason: string) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
  onEditEmployee: (employee: Employee) => void;
  onCreateEmployee: () => void;
  onOpenTemplatesTab: () => void;
  onJumpToWeek: (date: Date) => void;
}

export function AppMainContent({
  db,
  activeTab,
  periodMode,
  planningMode,
  onPlanningModeChange,
  derived,
  planning,
  team,
  settingsActions,
  onSelectMonthDate,
  onOpenShiftModal,
  onOpenQuickAssignModal,
  onAssignUnassignedSlot,
  onShiftDropRejected,
  onOpenEmployeeDetail,
  onEditEmployee,
  onCreateEmployee,
  onOpenTemplatesTab,
  onJumpToWeek,
}: AppMainContentProps) {
  return (
    <main className="flex-1 min-w-0 p-3 sm:p-4 space-y-4">
      {activeTab === "planning" && periodMode === "DAY" && (
        <DayTimelineView
          dateInfo={derived.activeDateInfo}
          dayShifts={derived.periodShifts}
          rolesMap={derived.rolesMap}
          salleEmployees={derived.salleEmployees}
          cuisineEmployees={derived.cuisineEmployees}
          activeServices={derived.activeServices}
          planningMode={planningMode}
          onPlanningModeChange={onPlanningModeChange}
          isLocked={
            derived.isWeekPublished ||
            derived.lockedDateSet.has(derived.activeDateInfo.iso)
          }
          isWeekPublished={derived.isWeekPublished}
          onToggleLockDate={planning.toggleLockDate}
          onCellClick={onOpenShiftModal}
          onOpenEmployeeDetail={onOpenEmployeeDetail}
        />
      )}

      {activeTab === "planning" &&
        periodMode === "WEEK" &&
        planningMode === "EMPLOYEE" && (
          <PlanningByEmployeeView
            db={db}
            weekDates={derived.weekDates}
            weekShifts={derived.weekShifts}
            rolesMap={derived.rolesMap}
            salleEmployees={derived.salleEmployees}
            cuisineEmployees={derived.cuisineEmployees}
            activeServices={derived.activeServices}
            getHalfDayConfig={derived.getHalfDayConfig}
            analytics={derived.analytics}
            planningMode={planningMode}
            onPlanningModeChange={onPlanningModeChange}
            lockedDateSet={derived.lockedDateSet}
            isWeekPublished={derived.isWeekPublished}
            onToggleLockDate={planning.toggleLockDate}
            onToggleShiftLock={planning.handleToggleShiftLock}
            onToggleEmployeeWeekLock={planning.handleToggleEmployeeWeekLock}
            onCellClick={onOpenShiftModal}
            onQuickAssignSlot={onOpenQuickAssignModal}
            onAssignUnassignedSlot={onAssignUnassignedSlot}
            onShiftDrop={planning.handleShiftDrop}
            onShiftDropRejected={onShiftDropRejected}
            onOpenEmployeeDetail={onOpenEmployeeDetail}
          />
        )}

      {activeTab === "planning" &&
        periodMode === "WEEK" &&
        planningMode === "ROLE" && (
          <PlanningByRoleView
            db={db}
            weekDates={derived.weekDates}
            weekShifts={derived.weekShifts}
            salleRoles={derived.salleRoles}
            cuisineRoles={derived.cuisineRoles}
            activeServices={derived.activeServices}
            getHalfDayConfig={derived.getHalfDayConfig}
            planningMode={planningMode}
            onPlanningModeChange={onPlanningModeChange}
            lockedDateSet={derived.lockedDateSet}
            isWeekPublished={derived.isWeekPublished}
            onToggleLockDate={planning.toggleLockDate}
            onQuickAssign={onOpenQuickAssignModal}
            onEditShift={onOpenShiftModal}
          />
        )}

      {activeTab === "planning" && periodMode === "MONTH" && (
        <MonthOverviewView
          monthWeeks={derived.monthWeeks}
          db={db}
          activeServices={derived.activeServices}
          getHalfDayConfigForWeek={derived.getHalfDayConfigForWeek}
          getTemplateForWeek={derived.getTemplateForWeek}
          onSelectDate={onSelectMonthDate}
        />
      )}

      {activeTab === "templates" && (
        <TemplatesAndSeasonsView
          db={db}
          activeServices={derived.activeServices}
          rolesMap={derived.rolesMap}
          salleRoles={derived.salleRoles}
          cuisineRoles={derived.cuisineRoles}
          weekShifts={derived.weekShifts}
          onUpsertTemplate={planning.handleUpsertWeekTemplate}
          onSaveFromCurrentWeek={planning.handleSaveWeekTemplate}
          onDuplicateTemplate={planning.handleDuplicateWeekTemplate}
          onSetDefaultTemplate={planning.handleSetDefaultWeekTemplate}
          onDeleteTemplate={planning.handleDeleteWeekTemplate}
          onAssignWeeks={planning.handleAssignWeekTemplate}
          onJumpToWeek={onJumpToWeek}
        />
      )}

      {activeTab === "team" && (
        <TeamView
          employees={db.employees}
          roles={db.roles}
          rolesMap={derived.rolesMap}
          employeeHours={derived.analytics.employeeHours}
          weekFactor={derived.analytics.weekFactor}
          onCreateEmployee={onCreateEmployee}
          onEditEmployee={onEditEmployee}
          onDeleteEmployee={team.requestDeleteEmployee}
          onOpenEmployeeDetail={onOpenEmployeeDetail}
        />
      )}

      {activeTab === "stats" && (
        <StatsView
          periodMode={periodMode}
          periodLabel={derived.periodLabel}
          db={db}
          salleRoles={derived.salleRoles}
          cuisineRoles={derived.cuisineRoles}
          rolesMap={derived.rolesMap}
          analytics={derived.analytics}
          onOpenEmployeeDetail={onOpenEmployeeDetail}
        />
      )}

      {activeTab === "settings" && (
        <SettingsView
          settings={db.settings}
          days={DAYS}
          salleRoles={derived.salleRoles}
          cuisineRoles={derived.cuisineRoles}
          activeServices={derived.activeServices}
          getHalfDayConfig={derived.getHalfDayConfig}
          updateSettings={settingsActions.updateSettings}
          updateHalfDayConfig={settingsActions.updateHalfDayConfig}
          updateRole={settingsActions.updateRole}
          onOpenTemplatesTab={onOpenTemplatesTab}
        />
      )}
    </main>
  );
}
