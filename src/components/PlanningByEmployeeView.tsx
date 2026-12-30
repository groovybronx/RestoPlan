import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertCircle,
  Ban,
  Coffee,
  Lock,
  LockOpen,
  Moon,
  Plus,
  Sun,
  Utensils,
  Wine,
} from "lucide-react";
import { Fragment, memo, useMemo, useState } from "react";
import { STATUS_META } from "../data/defaults";
import {
  type SlotBlockReason,
  getEmployeeSlotBlockReason,
  validateShiftDrop,
} from "../domain/absences";
import type { HalfDayConfigGetter } from "../domain/analytics";
import type {
  Database,
  DateInfo,
  Department,
  Employee,
  PlanningMode,
  Role,
  RolesMap,
  ScheduleAnalytics,
  ServiceType,
  Shift,
  UnderstaffedSlot,
} from "../types";
import {
  calculateDurationHours,
  formatDateISO,
  formatHours,
  formatHoursHHMM,
} from "../utils/time";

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

interface DropCellData {
  employeeId: string;
  dateIso: string;
  dayOfWeek: number;
  isOpen: boolean;
  isLocked: boolean;
}

type DragPayload =
  { kind: "shift"; shift: Shift } | { kind: "vacant"; slot: UnderstaffedSlot };

function getInitials(emp: Employee): string {
  const f = emp.firstName.trim().charAt(0).toUpperCase();
  const l = emp.lastName.trim().charAt(0).toUpperCase();
  return `${f}${l}` || "?";
}

function getAvatarTone(department: Department): string {
  return department === "CUISINE"
    ? "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30"
    : "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/30";
}

interface DraggableShiftCardProps {
  shift: Shift;
  role: Role | undefined;
  hasConflict: boolean;
  isLocked: boolean;
  onClick: () => void;
}

function DraggableShiftCard({
  shift,
  role,
  hasConflict,
  isLocked,
  onClick,
}: DraggableShiftCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `shift_${shift.id}`,
      disabled: isLocked,
      data: { kind: "shift", shift } satisfies DragPayload,
    });

  const isWorked = shift.status === "WORKED";
  const meta = STATUS_META[shift.status];
  const color = role?.color ?? "#64748B";
  const duration = isWorked
    ? calculateDurationHours(shift.startTime, shift.endTime)
    : 0;

  const style = isWorked
    ? {
        transform: CSS.Translate.toString(transform),
        opacity: isDragging ? 0.35 : 1,
        backgroundColor: `${color}22`,
        boxShadow: `inset 3.5px 0 0 ${hasConflict ? "#EF4444" : color}`,
        borderColor: hasConflict ? "#EF4444" : `${color}55`,
      }
    : {
        transform: CSS.Translate.toString(transform),
        opacity: isDragging ? 0.35 : 1,
      };

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={(e) => {
        e.stopPropagation();
        if (!isLocked) {
          onClick();
        }
      }}
      style={style}
      className={
        isWorked
          ? `group/card relative rounded-md border px-2 py-1.5 text-left transition-all select-none ${
              isLocked
                ? "cursor-not-allowed opacity-85"
                : "cursor-grab active:cursor-grabbing hover:brightness-97 dark:hover:brightness-110"
            }`
          : `rounded-md border px-2 py-1.5 text-[11px] font-semibold flex items-center justify-between select-none ${
              isLocked ? "cursor-not-allowed opacity-75" : "cursor-grab"
            } ${meta.badge}`
      }
      title={
        isLocked
          ? "Journée ou semaine verrouillée"
          : isWorked
            ? `${shift.startTime} - ${shift.endTime} · ${role?.name ?? "Poste"} (${shift.service === "MIDI" ? "Midi" : "Soir"}) — Cliquer pour éditer ou glisser`
            : `${meta.label} — Cliquer pour éditer`
      }
    >
      {isWorked ? (
        <>
          <div className="flex items-center justify-between gap-1 text-[11px] leading-tight">
            <span className="font-bold text-[var(--rp-text-primary)] tabular-nums truncate">
              {shift.startTime} - {shift.endTime}
            </span>
            <span className="text-[10px] font-medium text-[var(--rp-text-secondary)] tabular-nums shrink-0">
              {formatHours(duration)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1 mt-0.5">
            <span className="text-[10px] text-[var(--rp-text-secondary)] truncate flex items-center gap-1">
              {shift.service === "MIDI" ? (
                <Sun className="w-2.5 h-2.5 text-amber-500 shrink-0" />
              ) : (
                <Moon className="w-2.5 h-2.5 text-indigo-500 shrink-0" />
              )}
              <span className="truncate">{role?.name ?? "Poste"}</span>
              {shift.isAutoFilledExtra && (
                <span className="text-[9px] font-bold px-1 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">
                  E
                </span>
              )}
            </span>
            {hasConflict && (
              <AlertCircle
                aria-label="Conflit détecté"
                className="w-3.5 h-3.5 text-rose-500 shrink-0"
              />
            )}
          </div>
        </>
      ) : (
        <>
          <span>{meta.label}</span>
          <span className="opacity-70 text-[9px]">
            {shift.service === "MIDI" ? "M" : "S"}
          </span>
        </>
      )}
    </div>
  );
}

interface DraggableVacantChipProps {
  slot: UnderstaffedSlot;
  role: Role | undefined;
  isLocked: boolean;
  onClick: () => void;
}

function DraggableVacantChip({
  slot,
  role,
  isLocked,
  onClick,
}: DraggableVacantChipProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `vacant_${slot.dateIso}_${slot.service}_${slot.roleId}`,
      disabled: isLocked,
      data: { kind: "vacant", slot } satisfies DragPayload,
    });

  const color = role?.color ?? "#64748B";

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={onClick}
      style={{
        transform: CSS.Translate.toString(transform),
        opacity: isDragging ? 0.35 : 1,
        borderColor: `${color}88`,
        backgroundColor: `${color}18`,
      }}
      title={
        isLocked
          ? "Journée verrouillée"
          : `${slot.missing} ${role?.name ?? "poste"}(s) vacant(s) (${slot.service === "MIDI" ? "Midi" : "Soir"}) — Cliquer pour assigner ou glisser vers un employé`
      }
      className={`rounded-md border border-dashed px-2 py-1 text-[10px] font-medium flex items-center justify-between gap-1 select-none transition-colors ${
        isLocked
          ? "cursor-not-allowed opacity-60"
          : "cursor-grab active:cursor-grabbing hover:bg-[var(--rp-bg-hover)]"
      }`}
    >
      <span className="flex items-center gap-1 truncate text-[var(--rp-text-primary)]">
        {slot.service === "MIDI" ? (
          <Sun className="w-2.5 h-2.5 text-amber-500 shrink-0" />
        ) : (
          <Moon className="w-2.5 h-2.5 text-indigo-500 shrink-0" />
        )}
        <span className="truncate">{role?.name ?? "Poste"}</span>
      </span>
      <span className="font-bold text-rose-600 dark:text-rose-400 shrink-0 tabular-nums">
        -{slot.missing}
      </span>
    </div>
  );
}

interface DayCellProps {
  emp: Employee;
  dateInfo: DateInfo;
  isToday: boolean;
  isLocked: boolean;
  isOpen: boolean;
  shifts: Shift[];
  rolesMap: RolesMap;
  conflictKeys: ReadonlySet<string>;
  block: SlotBlockReason | null;
  activeServices: ServiceType[];
  onCellClick: (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
    existingShift: Shift | null,
  ) => void;
}

function DayCell({
  emp,
  dateInfo,
  isToday,
  isLocked,
  isOpen,
  shifts,
  rolesMap,
  conflictKeys,
  block,
  activeServices,
  onCellClick,
}: DayCellProps) {
  const dropId = `cell_${emp.id}_${dateInfo.iso}`;
  const { setNodeRef, isOver } = useDroppable({
    id: dropId,
    disabled: isLocked || !isOpen,
    data: {
      employeeId: emp.id,
      dateIso: dateInfo.iso,
      dayOfWeek: dateInfo.dayOfWeek,
      isOpen,
      isLocked,
    } satisfies DropCellData,
  });

  const sortedShifts = [...shifts].sort((a, b) =>
    a.service === b.service
      ? a.startTime.localeCompare(b.startTime)
      : a.service === "MIDI"
        ? -1
        : 1,
  );

  const defaultService = activeServices.includes("MIDI")
    ? shifts.some((s) => s.service === "MIDI") &&
      activeServices.includes("SOIR")
      ? "SOIR"
      : "MIDI"
    : (activeServices[0] ?? "MIDI");

  const canAdd = isOpen && !isLocked && shifts.length < activeServices.length;

  return (
    <td
      ref={setNodeRef}
      style={isToday ? { backgroundColor: "var(--rp-today-bg)" } : undefined}
      onClick={() => {
        if (canAdd) {
          onCellClick(emp.id, dateInfo.iso, defaultService, null);
        }
      }}
      className={`group/cell align-top border-r border-b border-[var(--rp-border)] p-1.5 min-w-[132px] h-[64px] transition-colors relative ${
        isLocked
          ? "bg-[var(--rp-bg-subtle)]/70"
          : !isOpen
            ? "bg-[var(--rp-bg-muted)]/40"
            : isOver
              ? "ring-2 ring-inset ring-blue-500 bg-blue-50/70 dark:bg-blue-500/15"
              : canAdd
                ? "cursor-pointer hover:bg-[var(--rp-bg-hover)]/60"
                : ""
      }`}
    >
      <div className="flex flex-col gap-1 min-h-[50px]">
        {sortedShifts.map((shift) => {
          const conflictKey = `${emp.id}_${dateInfo.iso}_${shift.service}`;
          return (
            <DraggableShiftCard
              key={shift.id}
              shift={shift}
              role={rolesMap[shift.roleId]}
              hasConflict={conflictKeys.has(conflictKey)}
              isLocked={isLocked}
              onClick={() =>
                onCellClick(emp.id, dateInfo.iso, shift.service, shift)
              }
            />
          );
        })}

        {sortedShifts.length === 0 && !isOpen && (
          <div className="flex-1 flex items-center justify-center text-[10px] text-[var(--rp-text-muted)] opacity-60 select-none">
            Fermé
          </div>
        )}

        {sortedShifts.length === 0 && isOpen && block && (
          <div
            title={block.detail}
            className={`flex-1 flex items-center justify-center rounded-md border border-l-[3.5px] px-2 py-2 text-[11px] font-semibold select-none ${
              block.kind === "FIXED_REST"
                ? "bg-[repeating-linear-gradient(135deg,#f1f5f9,#f1f5f9_7px,#e2e8f0_7px,#e2e8f0_14px)] dark:bg-[repeating-linear-gradient(135deg,rgba(51,65,85,0.55),rgba(51,65,85,0.55)_7px,rgba(15,23,42,0.55)_7px,rgba(15,23,42,0.55)_14px)] border-slate-300 dark:border-slate-600 border-l-slate-500 dark:border-l-slate-400 text-slate-800 dark:text-slate-100"
                : block.absence?.type === "MALADIE"
                  ? "bg-rose-50/90 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 border-l-rose-500 text-rose-800 dark:text-rose-200"
                  : block.absence?.type === "REPOS_EXC"
                    ? "bg-violet-50/90 dark:bg-violet-500/15 border-violet-200 dark:border-violet-500/35 border-l-violet-500 text-violet-800 dark:text-violet-200"
                    : "bg-fuchsia-50/90 dark:bg-fuchsia-500/15 border-fuchsia-200 dark:border-fuchsia-500/35 border-l-fuchsia-500 text-fuchsia-800 dark:text-fuchsia-200"
            }`}
          >
            <span
              className={`inline-flex items-center gap-1.5 min-w-0 ${
                block.kind === "FIXED_REST"
                  ? "px-2 py-0.5 rounded-full bg-white/90 dark:bg-slate-900/85 border border-slate-300/80 dark:border-slate-600/80 shadow-sm"
                  : ""
              }`}
            >
              {block.kind === "FIXED_REST" ? (
                <Coffee className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Ban className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">{block.label}</span>
            </span>
          </div>
        )}

        {sortedShifts.length === 0 && isOpen && !block && !isLocked && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCellClick(emp.id, dateInfo.iso, defaultService, null);
            }}
            aria-label={`Ajouter un shift pour ${emp.firstName} ${emp.lastName} le ${dateInfo.label}`}
            className="flex-1 flex items-center justify-center rounded-md border-2 border-transparent group-hover/cell:border-blue-500/70 group-hover/cell:bg-blue-50/40 dark:group-hover/cell:bg-blue-500/10 focus-visible:outline-none focus-visible:border-blue-500 focus-visible:bg-blue-50/40 dark:focus-visible:bg-blue-500/10 transition-all"
          >
            <span className="opacity-0 group-hover/cell:opacity-100 group-focus-within/cell:opacity-100 w-7 h-7 rounded-full border-2 border-blue-500 text-blue-600 dark:text-blue-400 flex items-center justify-center transition-opacity">
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </span>
          </button>
        )}

        {sortedShifts.length > 0 && canAdd && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCellClick(emp.id, dateInfo.iso, defaultService, null);
            }}
            aria-label={`Ajouter un shift pour ${emp.firstName} le ${dateInfo.label}`}
            className="opacity-0 group-hover/cell:opacity-100 h-5 rounded border border-dashed border-blue-400/70 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/15 flex items-center justify-center text-[10px] font-medium transition-opacity"
          >
            <Plus className="w-3 h-3" />
          </button>
        )}
      </div>
    </td>
  );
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
  onCellClick,
  onQuickAssignSlot,
  onAssignUnassignedSlot,
  onShiftDrop,
  onShiftDropRejected,
  onOpenEmployeeDetail,
}: PlanningByEmployeeViewProps) {
  const [activeDrag, setActiveDrag] = useState<DragPayload | null>(null);
  const todayIso = useMemo(() => formatDateISO(new Date()), []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const shiftsByEmpDate = useMemo(() => {
    const map = new Map<string, Shift[]>();
    for (const s of weekShifts) {
      const key = `${s.employeeId}_${s.date}`;
      const list = map.get(key);
      if (list) list.push(s);
      else map.set(key, [s]);
    }
    return map;
  }, [weekShifts]);

  const conflictKeys = useMemo(() => {
    const set = new Set<string>();
    for (const alert of analytics.alerts) {
      if (alert.employeeId && alert.date && alert.service) {
        set.add(`${alert.employeeId}_${alert.date}_${alert.service}`);
      }
    }
    return set;
  }, [analytics.alerts]);

  const vacantByDate = useMemo(() => {
    const map = new Map<string, UnderstaffedSlot[]>();
    for (const slot of analytics.understaffedSlots) {
      const list = map.get(slot.dateIso);
      if (list) list.push(slot);
      else map.set(slot.dateIso, [slot]);
    }
    return map;
  }, [analytics.understaffedSlots]);

  const dailySummary = useMemo(() => {
    return weekDates.map((d) => {
      const empSet = new Set<string>();
      let hours = 0;
      for (const s of weekShifts) {
        if (s.date === d.iso && s.status === "WORKED") {
          empSet.add(s.employeeId);
          hours += calculateDurationHours(s.startTime, s.endTime);
        }
      }
      return { iso: d.iso, count: empSet.size, hours };
    });
  }, [weekDates, weekShifts]);

  const totalWeekHours = useMemo(
    () => dailySummary.reduce((acc, d) => acc + d.hours, 0),
    [dailySummary],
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

  const renderDepartmentRows = (
    label: string,
    department: Department,
    employees: Employee[],
  ) => {
    if (employees.length === 0) return null;
    return (
      <Fragment key={department}>
        <tr className="bg-[var(--rp-bg-subtle)]">
          <td
            colSpan={9}
            className="px-3 py-1.5 border-b border-[var(--rp-border)] text-[10px] font-bold uppercase tracking-wider text-[var(--rp-text-muted)]"
          >
            <span className="inline-flex items-center gap-1.5">
              {department === "SALLE" ? (
                <Wine className="w-3 h-3 text-sky-500" />
              ) : (
                <Utensils className="w-3 h-3 text-amber-500" />
              )}
              {label} · {employees.length}
            </span>
          </td>
        </tr>
        {employees.map((emp) => {
          const workedHours = analytics.employeeHours[emp.id] ?? 0;
          const contract = emp.weeklyContractHours;
          const delta = contract !== null ? workedHours - contract : null;

          return (
            <tr
              key={emp.id}
              className="bg-[var(--rp-bg-surface)] hover:bg-[var(--rp-bg-hover)]/25 transition-colors"
            >
              {/* Sticky left employee info */}
              <th
                scope="row"
                className="sticky left-0 z-10 bg-[var(--rp-bg-surface)] border-r border-b border-[var(--rp-border)] p-0 text-left align-middle hover:bg-[var(--rp-bg-hover)] transition-colors min-w-[200px] max-w-[220px]"
              >
                <button
                  type="button"
                  onClick={() => onOpenEmployeeDetail(emp.id)}
                  className="w-full h-full px-3 py-2 text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                >
                  <div
                    className={`w-8 h-8 rounded-full border text-[11px] font-bold flex items-center justify-center shrink-0 ${getAvatarTone(department)}`}
                  >
                    {getInitials(emp)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-semibold text-[var(--rp-text-primary)] truncate leading-tight">
                      {emp.firstName} {emp.lastName}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[10px] font-medium text-[var(--rp-text-muted)]">
                        {emp.status === "EXTRA"
                          ? "Extra"
                          : contract !== null
                            ? `${contract}h`
                            : "Contrat"}
                      </span>
                    </div>
                  </div>
                </button>
              </th>

              {/* Day cells */}
              {weekDates.map((d) => {
                const openServices = activeServices.filter(
                  (svc) => getHalfDayConfig(d.dayOfWeek, svc).isOpen,
                );
                const isOpen = openServices.length > 0;
                const isLocked = isWeekPublished || lockedDateSet.has(d.iso);
                const shifts = shiftsByEmpDate.get(`${emp.id}_${d.iso}`) ?? [];
                const block =
                  openServices.length > 0
                    ? getEmployeeSlotBlockReason(
                        db.absences,
                        emp.id,
                        d.iso,
                        d.dayOfWeek,
                        emp.fixedRestDays,
                      )
                    : null;

                return (
                  <DayCell
                    key={d.iso}
                    emp={emp}
                    dateInfo={d}
                    isToday={d.iso === todayIso}
                    isLocked={isLocked}
                    isOpen={isOpen}
                    shifts={shifts}
                    rolesMap={rolesMap}
                    conflictKeys={conflictKeys}
                    block={block}
                    activeServices={activeServices}
                    onCellClick={onCellClick}
                  />
                );
              })}

              {/* Sticky right Total column */}
              <td className="sticky right-0 z-10 bg-[var(--rp-bg-surface)] border-l border-b border-[var(--rp-border)] px-3 py-2 text-right align-middle min-w-[100px]">
                <div className="text-[12px] font-bold text-[var(--rp-text-primary)] tabular-nums">
                  {formatHoursHHMM(workedHours)}
                </div>
                {delta !== null ? (
                  <div
                    className={`text-[10px] font-semibold tabular-nums mt-0.5 ${
                      Math.abs(delta) < 0.05
                        ? "text-emerald-600 dark:text-emerald-400"
                        : delta > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-blue-600 dark:text-blue-400"
                    }`}
                  >
                    {Math.abs(delta) < 0.05
                      ? "OK"
                      : delta > 0
                        ? `+ ${formatHoursHHMM(delta)}`
                        : `- ${formatHoursHHMM(delta)}`}
                  </div>
                ) : (
                  <div className="text-[10px] text-[var(--rp-text-muted)] mt-0.5">
                    Extra
                  </div>
                )}
              </td>
            </tr>
          );
        })}
      </Fragment>
    );
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="bg-[var(--rp-bg-surface)] border border-[var(--rp-border)] rounded-xl overflow-hidden shadow-xs print-clean">
        {isWeekPublished && (
          <div className="no-print px-3 py-1.5 bg-emerald-50 border-b border-emerald-200 text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              Semaine publiée et verrouillée. Repassez en brouillon dans la
              barre du haut pour modifier les créneaux.
            </span>
          </div>
        )}

        <div className="overflow-auto max-h-[calc(100vh-120px)]">
          <table className="w-full border-separate border-spacing-0 text-xs">
            <thead className="sticky top-0 z-20 bg-[var(--rp-bg-surface)]">
              <tr>
                {/* Corner toggle: Employés | Postes */}
                <th className="sticky left-0 z-30 bg-[var(--rp-bg-surface)] border-r border-b border-[var(--rp-border)] px-3 py-2 text-left align-bottom min-w-[200px]">
                  <div className="flex items-center gap-3 text-[12px]">
                    <button
                      type="button"
                      onClick={() => onPlanningModeChange("EMPLOYEE")}
                      className={`relative pb-1.5 font-semibold transition-colors ${
                        planningMode === "EMPLOYEE"
                          ? "text-[var(--rp-text-primary)]"
                          : "text-[var(--rp-text-muted)] hover:text-[var(--rp-text-primary)]"
                      }`}
                    >
                      Employés
                      {planningMode === "EMPLOYEE" && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlanningModeChange("ROLE")}
                      className={`relative pb-1.5 font-semibold transition-colors ${
                        planningMode === "ROLE"
                          ? "text-[var(--rp-text-primary)]"
                          : "text-[var(--rp-text-muted)] hover:text-[var(--rp-text-primary)]"
                      }`}
                    >
                      Postes
                      {planningMode === "ROLE" && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t" />
                      )}
                    </button>
                  </div>
                </th>

                {weekDates.map((d) => {
                  const isToday = d.iso === todayIso;
                  const isDayLocked = lockedDateSet.has(d.iso);
                  const effectivelyLocked = isWeekPublished || isDayLocked;
                  return (
                    <th
                      key={d.iso}
                      style={
                        isToday
                          ? { backgroundColor: "var(--rp-today-bg)" }
                          : undefined
                      }
                      className="bg-[var(--rp-bg-surface)] border-r border-b border-[var(--rp-border)] px-2 py-2 font-medium min-w-[132px]"
                    >
                      <div className="flex items-center justify-center gap-1.5 text-[12px]">
                        <span
                          className={
                            isToday
                              ? "font-semibold text-blue-700 dark:text-blue-300"
                              : "text-[var(--rp-text-secondary)]"
                          }
                        >
                          {d.short}.
                        </span>
                        <span
                          className={
                            isToday
                              ? "inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-600 text-white font-bold text-[11px]"
                              : "font-semibold text-[var(--rp-text-primary)]"
                          }
                        >
                          {d.dayNum}
                        </span>
                        <span className="text-[var(--rp-text-muted)]">
                          {d.monthShort}
                        </span>
                      </div>
                      <div className="no-print flex items-center justify-end mt-1">
                        <button
                          type="button"
                          disabled={isWeekPublished}
                          onClick={() => onToggleLockDate(d.iso)}
                          title={
                            isWeekPublished
                              ? "Semaine publiée (verrouillée)"
                              : isDayLocked
                                ? "Déverrouiller cette journée"
                                : "Verrouiller cette journée"
                          }
                          aria-label={
                            isDayLocked
                              ? `Déverrouiller le ${d.label} ${d.dayNum}`
                              : `Verrouiller le ${d.label} ${d.dayNum}`
                          }
                          className={`p-0.5 rounded transition-colors ${
                            effectivelyLocked
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-[var(--rp-text-muted)]/60 hover:text-[var(--rp-text-primary)]"
                          } disabled:cursor-not-allowed`}
                        >
                          {effectivelyLocked ? (
                            <Lock className="w-3.5 h-3.5" />
                          ) : (
                            <LockOpen className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </th>
                  );
                })}

                <th className="sticky right-0 z-30 bg-[var(--rp-bg-surface)] border-l border-b border-[var(--rp-border)] px-3 py-2 text-right font-semibold text-[var(--rp-text-primary)] min-w-[100px]">
                  Total
                </th>
              </tr>
            </thead>

            <tbody>
              {/* Unassigned / Vacant slots row */}
              <tr className="bg-[var(--rp-bg-subtle)]/50">
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-[var(--rp-bg-surface)] border-r border-b border-[var(--rp-border)] px-3 py-2 text-left"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 text-blue-600 dark:bg-blue-500/15 dark:border-blue-500/30 dark:text-blue-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                      N/A
                    </div>
                    <div>
                      <div className="text-[12px] font-semibold text-[var(--rp-text-primary)]">
                        Non assignés
                      </div>
                      <div className="text-[10px] text-[var(--rp-text-muted)]">
                        {analytics.understaffedSlots.reduce(
                          (acc, s) => acc + s.missing,
                          0,
                        )}{" "}
                        poste(s) vacant(s)
                      </div>
                    </div>
                  </div>
                </th>
                {weekDates.map((d) => {
                  const slots = vacantByDate.get(d.iso) ?? [];
                  const isToday = d.iso === todayIso;
                  const isLocked = isWeekPublished || lockedDateSet.has(d.iso);
                  return (
                    <td
                      key={d.iso}
                      style={
                        isToday
                          ? { backgroundColor: "var(--rp-today-bg)" }
                          : undefined
                      }
                      className="border-r border-b border-[var(--rp-border)] p-1.5 align-top"
                    >
                      <div className="flex flex-col gap-1">
                        {slots.map((slot) => (
                          <DraggableVacantChip
                            key={`${slot.dateIso}_${slot.service}_${slot.roleId}`}
                            slot={slot}
                            role={rolesMap[slot.roleId]}
                            isLocked={isLocked}
                            onClick={() => {
                              if (!isLocked) {
                                onQuickAssignSlot(
                                  slot.roleId,
                                  slot.dateIso,
                                  slot.service,
                                );
                              }
                            }}
                          />
                        ))}
                      </div>
                    </td>
                  );
                })}
                <td className="sticky right-0 z-10 bg-[var(--rp-bg-surface)] border-l border-b border-[var(--rp-border)] px-3 py-2 text-right font-semibold text-[var(--rp-text-muted)] tabular-nums">
                  {formatHoursHHMM(
                    Math.max(
                      0,
                      analytics.totalNeededHours - analytics.totalPlannedHours,
                    ),
                  )}
                </td>
              </tr>

              {renderDepartmentRows("Salle", "SALLE", salleEmployees)}
              {renderDepartmentRows("Cuisine", "CUISINE", cuisineEmployees)}
            </tbody>

            {/* Sticky bottom footer: Heures travaillées */}
            <tfoot className="sticky bottom-0 z-20 bg-[var(--rp-bg-surface)] shadow-[0_-1px_0_var(--rp-border)]">
              <tr>
                <th
                  scope="row"
                  className="sticky left-0 z-30 bg-[var(--rp-bg-surface)] border-r border-t border-[var(--rp-border)] px-3 py-2.5 text-left text-[12px] font-semibold text-[var(--rp-text-primary)]"
                >
                  Heures travaillées
                </th>
                {dailySummary.map((day) => {
                  const isToday = day.iso === todayIso;
                  return (
                    <td
                      key={day.iso}
                      style={
                        isToday
                          ? { backgroundColor: "var(--rp-today-bg)" }
                          : undefined
                      }
                      className="bg-[var(--rp-bg-surface)] border-r border-t border-[var(--rp-border)] px-2 py-2.5 text-center"
                    >
                      <div className="flex items-center justify-center gap-2 text-[11px] tabular-nums">
                        <span className="text-[var(--rp-text-muted)]">
                          {day.count} pers.
                        </span>
                        <span className="font-bold text-[var(--rp-text-primary)]">
                          {formatHours(day.hours)}
                        </span>
                      </div>
                    </td>
                  );
                })}
                <td className="sticky right-0 z-30 bg-[var(--rp-bg-surface)] border-l border-t border-[var(--rp-border)] px-3 py-2.5 text-right text-[12px] font-bold text-[var(--rp-text-primary)] tabular-nums">
                  {formatHours(totalWeekHours)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {activeDrag?.kind === "shift" && (
          <div
            style={{
              backgroundColor: `${rolesMap[activeDrag.shift.roleId]?.color ?? "#3B82F6"}33`,
              boxShadow: `inset 3.5px 0 0 ${rolesMap[activeDrag.shift.roleId]?.color ?? "#3B82F6"}`,
            }}
            className="rounded-md border border-blue-500/60 bg-[var(--rp-bg-surface)] px-2.5 py-1.5 shadow-xl text-[11px] font-bold text-[var(--rp-text-primary)] pointer-events-none"
          >
            {activeDrag.shift.startTime} - {activeDrag.shift.endTime} ·{" "}
            {rolesMap[activeDrag.shift.roleId]?.name ?? "Shift"}
          </div>
        )}
        {activeDrag?.kind === "vacant" && (
          <div className="rounded-md border border-dashed border-blue-500 bg-[var(--rp-bg-surface)] px-2.5 py-1.5 shadow-xl text-[11px] font-semibold text-[var(--rp-text-primary)] pointer-events-none">
            {rolesMap[activeDrag.slot.roleId]?.name ?? "Poste"} (
            {activeDrag.slot.service === "MIDI" ? "Midi" : "Soir"})
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
});
