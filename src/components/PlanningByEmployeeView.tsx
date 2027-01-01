import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Lock } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { validateShiftDrop } from "../domain/absences";
import type { HalfDayConfigGetter } from "../domain/analytics";
import { FALLBACK_ROLE_COLOR, getRoleCardTintStyle } from "../styles/palette";
import { formatDepartmentLabel } from "../utils/labels";
import { formatServiceLabel } from "../utils/time";
import type {
  Database,
  DateInfo,
  Employee,
  PlanningMode,
  RolesMap,
  ScheduleAnalytics,
  ServiceType,
  Shift,
  UnderstaffedSlot,
} from "../types";
import { formatDateISO } from "../utils/time";
import { EmployeeDepartmentRows } from "./planning/EmployeeDepartmentRows";
import { PlanningGridFooter } from "./planning/PlanningGridFooter";
import { PlanningGridHeader } from "./planning/PlanningGridHeader";
import { VacantSlotsRow } from "./planning/VacantSlotsRow";
import {
  type DragPayload,
  type DropCellData,
  buildPlanningGridMetrics,
} from "./planning/employeeGridHelpers";

interface PlanningByEmployeeViewProps {
  db: Database;
  weekDates: DateInfo[];
  weekShifts: Shift[];
  rolesMap: RolesMap;
  salleEmployees: Employee[];
  cuisineEmployees: Employee[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  analytics: ScheduleAnalytics;
  planningMode: PlanningMode;
  onPlanningModeChange: (mode: PlanningMode) => void;
  lockedDateSet: ReadonlySet<string>;
  isWeekPublished: boolean;
  onToggleLockDate: (dateIso: string) => void;
  onToggleShiftLock?: (shiftId: string) => void;
  onToggleEmployeeWeekLock?: (employeeId: string) => void;
  onCellClick: (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
    existingShift: Shift | null,
  ) => void;
  onQuickAssignSlot: (
    roleId: string,
    dateIso: string,
    service: ServiceType,
  ) => void;
  onAssignUnassignedSlot: (slot: UnderstaffedSlot, employeeId: string) => void;
  onShiftDrop: (
    shift: Shift,
    targetEmployeeId: string,
    targetDateIso: string,
    targetService: ServiceType,
    isCopy: boolean,
  ) => void;
  onShiftDropRejected: (reason: string) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
}

export const PlanningByEmployeeView = memo(function PlanningByEmployeeView({
  db,
  weekDates,
  weekShifts,
  rolesMap,
  salleEmployees,
  cuisineEmployees,
  activeServices,
  getHalfDayConfig,
  analytics,
  planningMode,
  onPlanningModeChange,
  lockedDateSet,
  isWeekPublished,
  onToggleLockDate,
  onToggleShiftLock,
  onToggleEmployeeWeekLock,
  onCellClick,
  onQuickAssignSlot,
  onAssignUnassignedSlot,
  onShiftDrop,
  onShiftDropRejected,
  onOpenEmployeeDetail,
}: PlanningByEmployeeViewProps) {
  const [activeDrag, setActiveDrag] = useState<DragPayload | null>(null);
  const [hiddenEmployeeIds, setHiddenEmployeeIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const todayIso = useMemo(() => formatDateISO(new Date()), []);

  const allEmployeeIds = useMemo(
    () => [...salleEmployees, ...cuisineEmployees].map((e) => e.id),
    [salleEmployees, cuisineEmployees],
  );

  const visibleEmployeeCount = useMemo(
    () => allEmployeeIds.filter((id) => !hiddenEmployeeIds.has(id)).length,
    [allEmployeeIds, hiddenEmployeeIds],
  );

  const handleToggleEmployeeVisibility = (employeeId: string): void => {
    setHiddenEmployeeIds((prev) => {
      const next = new Set(prev);
      if (next.has(employeeId)) next.delete(employeeId);
      else next.add(employeeId);
      return next;
    });
  };

  const handleShowAllEmployees = (): void => {
    setHiddenEmployeeIds(new Set());
  };

  const handleHideAllEmployees = (): void => {
    setHiddenEmployeeIds(new Set(allEmployeeIds));
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const {
    shiftsByEmpDate,
    conflictKeys,
    vacantByDate,
    dailySummary,
    totalWeekHours,
    totalVacantCount,
  } = useMemo(
    () =>
      buildPlanningGridMetrics(
        weekDates,
        weekShifts,
        analytics,
        hiddenEmployeeIds,
      ),
    [weekDates, weekShifts, analytics, hiddenEmployeeIds],
  );

  const handleDragStart = (event: DragStartEvent): void => {
    const payload = event.active.data.current as DragPayload | undefined;
    if (payload) setActiveDrag(payload);
  };

  const handleDragEnd = (event: DragEndEvent): void => {
    setActiveDrag(null);
    const { active, over } = event;
    if (!over) return;

    const payload = active.data.current as DragPayload | undefined;
    const dropData = over.data.current as DropCellData | undefined;
    if (!payload || !dropData) return;

    if (dropData.isLocked) {
      onShiftDropRejected("Cette journée est verrouillée.");
      return;
    }

    const targetEmployee = db.employees.find(
      (e) => e.id === dropData.employeeId,
    );
    if (!targetEmployee) return;

    if (payload.kind === "vacant") {
      onAssignUnassignedSlot(payload.slot, dropData.employeeId);
      return;
    }

    const shift = payload.shift;
    const isCopy =
      Boolean(
        event.activatorEvent &&
        "altKey" in event.activatorEvent &&
        event.activatorEvent.altKey,
      ) ||
      Boolean(
        event.activatorEvent &&
        "ctrlKey" in event.activatorEvent &&
        event.activatorEvent.ctrlKey,
      );

    const targetServiceCfg = getHalfDayConfig(
      dropData.dayOfWeek,
      shift.service,
    );
    const validation = validateShiftDrop({
      shift,
      targetEmployee,
      targetDateIso: dropData.dateIso,
      targetDayOfWeek: dropData.dayOfWeek,
      targetService: shift.service,
      isSlotOpen: targetServiceCfg.isOpen,
      isCopy,
      allShifts: db.shifts,
      absences: db.absences,
    });
    if (!validation.allowed) {
      onShiftDropRejected(validation.reason ?? "Déplacement non autorisé.");
      return;
    }

    onShiftDrop(
      shift,
      dropData.employeeId,
      dropData.dateIso,
      shift.service,
      isCopy,
    );
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="rp-grid-frame print-clean">
        {isWeekPublished && (
          <div className="no-print px-3 py-1.5 rp-alert-success border-x-0 border-t-0 text-xs font-medium flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              Semaine publiée et verrouillée. Repassez en brouillon dans la
              barre du haut pour modifier les créneaux.
            </span>
          </div>
        )}

        <div className="overflow-auto max-h-[calc(100vh-120px)]">
          <table className="w-full border-separate border-spacing-0 text-xs">
            <PlanningGridHeader
              weekDates={weekDates}
              todayIso={todayIso}
              planningMode={planningMode}
              onPlanningModeChange={onPlanningModeChange}
              lockedDateSet={lockedDateSet}
              isWeekPublished={isWeekPublished}
              onToggleLockDate={onToggleLockDate}
              visibleEmployeeCount={visibleEmployeeCount}
              totalEmployeeCount={allEmployeeIds.length}
              onShowAllEmployees={handleShowAllEmployees}
              onHideAllEmployees={handleHideAllEmployees}
            />

            <tbody>
              <VacantSlotsRow
                weekDates={weekDates}
                todayIso={todayIso}
                vacantByDate={vacantByDate}
                totalVacantCount={totalVacantCount}
                totalNeededHours={analytics.totalNeededHours}
                totalPlannedHours={analytics.totalPlannedHours}
                rolesMap={rolesMap}
                operationMode={db.settings.operationMode}
                lockedDateSet={lockedDateSet}
                isWeekPublished={isWeekPublished}
                onQuickAssignSlot={onQuickAssignSlot}
              />

              <EmployeeDepartmentRows
                label={formatDepartmentLabel("SALLE")}
                department="SALLE"
                employees={salleEmployees}
                weekDates={weekDates}
                todayIso={todayIso}
                operationMode={db.settings.operationMode}
                activeServices={activeServices}
                getHalfDayConfig={getHalfDayConfig}
                isWeekPublished={isWeekPublished}
                lockedDateSet={lockedDateSet}
                shiftsByEmpDate={shiftsByEmpDate}
                absences={db.absences}
                rolesMap={rolesMap}
                conflictKeys={conflictKeys}
                employeeHours={analytics.employeeHours}
                hiddenEmployeeIds={hiddenEmployeeIds}
                onToggleEmployeeVisibility={handleToggleEmployeeVisibility}
                onToggleShiftLock={onToggleShiftLock}
                onToggleEmployeeWeekLock={onToggleEmployeeWeekLock}
                onCellClick={onCellClick}
                onOpenEmployeeDetail={onOpenEmployeeDetail}
              />

              <EmployeeDepartmentRows
                label={formatDepartmentLabel("CUISINE")}
                department="CUISINE"
                employees={cuisineEmployees}
                weekDates={weekDates}
                todayIso={todayIso}
                operationMode={db.settings.operationMode}
                activeServices={activeServices}
                getHalfDayConfig={getHalfDayConfig}
                isWeekPublished={isWeekPublished}
                lockedDateSet={lockedDateSet}
                shiftsByEmpDate={shiftsByEmpDate}
                absences={db.absences}
                rolesMap={rolesMap}
                conflictKeys={conflictKeys}
                employeeHours={analytics.employeeHours}
                hiddenEmployeeIds={hiddenEmployeeIds}
                onToggleEmployeeVisibility={handleToggleEmployeeVisibility}
                onToggleShiftLock={onToggleShiftLock}
                onToggleEmployeeWeekLock={onToggleEmployeeWeekLock}
                onCellClick={onCellClick}
                onOpenEmployeeDetail={onOpenEmployeeDetail}
              />
            </tbody>

            <PlanningGridFooter
              dailySummary={dailySummary}
              todayIso={todayIso}
              totalWeekHours={totalWeekHours}
            />
          </table>
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {activeDrag?.kind === "shift" && (
          <div
            style={getRoleCardTintStyle(
              rolesMap[activeDrag.shift.roleId]?.color ?? FALLBACK_ROLE_COLOR,
              { bgAlpha: "33" },
            )}
            className="rounded-md border border-accent/60 bg-surface px-2.5 py-1.5 shadow-xl text-[11px] font-bold text-fg pointer-events-none"
          >
            {activeDrag.shift.startTime} - {activeDrag.shift.endTime} ·{" "}
            {rolesMap[activeDrag.shift.roleId]?.name ?? "Shift"}
          </div>
        )}
        {activeDrag?.kind === "vacant" && (
          <div className="rounded-md border border-dashed border-accent bg-surface px-2.5 py-1.5 shadow-xl text-[11px] font-semibold text-fg pointer-events-none">
            {rolesMap[activeDrag.slot.roleId]?.name ?? "Poste"} (
            {formatServiceLabel(
              activeDrag.slot.service,
              db.settings.operationMode,
            )}
            )
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
});
