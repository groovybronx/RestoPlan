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
import { AlertTriangle, Ban, Plus, Utensils, Wine } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Fragment, memo, type ReactNode, useEffect, useState } from "react";
import { STATUS_META } from "../data/defaults";
import {
  ABSENCE_TYPE_META,
  getEmployeeSlotBlockReason,
  validateShiftDrop,
} from "../domain/absences";
import type { HalfDayConfigGetter } from "../domain/analytics";
import type {
  Database,
  DateInfo,
  Department,
  Employee,
  Role,
  RolesMap,
  ScheduleAnalytics,
  ServiceType,
  Shift,
} from "../types";
import { formatHours } from "../utils/time";

interface PlanningByEmployeeViewProps {
  db: Database;
  weekDates: DateInfo[];
  weekShifts: Shift[];
  rolesMap: RolesMap;
  salleRoles: Role[];
  cuisineRoles: Role[];
  salleEmployees: Employee[];
  cuisineEmployees: Employee[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  analytics: ScheduleAnalytics;
  onCellClick: (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
    existingShift: Shift | null,
  ) => void;
  onShiftDrop: (
    shift: Shift,
    targetEmployeeId: string,
    targetDateIso: string,
    targetService: ServiceType,
    isCopy: boolean,
  ) => void;
  onShiftDropRejected: (reason: string) => void;
  onOpenEmployeeDetail: (employeeId: string) => void;
  onOpenAlerts: () => void;
}

interface DropCellData {
  employeeId: string;
  dateIso: string;
  dayOfWeek: number;
  service: ServiceType;
  isOpen: boolean;
}

interface DraggableShiftCardProps {
  shift: Shift;
  role: Role | undefined;
  hasConflict: boolean;
  onClick: () => void;
}

function DraggableShiftCard({
  shift,
  role,
  hasConflict,
  onClick,
}: DraggableShiftCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `shift_${shift.id}`,
      data: { shift },
    });

  const isWorked = shift.status === "WORKED";
  const meta = STATUS_META[shift.status];

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.35 : 1,
    ...(isWorked
      ? {
          backgroundColor: `${role?.color ?? "#64748B"}22`,
          border: `1px solid ${hasConflict ? "#F43F5E" : `${role?.color ?? "#64748B"}66`}`,
          boxShadow: `inset 3px 0 0 ${hasConflict ? "#F43F5E" : (role?.color ?? "#64748B")}`,
        }
      : undefined),
  };

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      style={style}
      className={
        isWorked
          ? "h-12 rounded-lg px-2 py-1 flex flex-col justify-between transition-all hover:scale-[1.03] cursor-grab active:cursor-grabbing touch-none select-none"
          : `h-12 rounded-lg px-2 flex flex-col items-center justify-center border text-[10px] font-semibold cursor-grab active:cursor-grabbing touch-none select-none ${meta.badge}`
      }
      title={
        hasConflict
          ? "Conflit : employé absent ou indisponible sur ce créneau"
          : "Glisser pour déplacer (Alt/Ctrl + glisser pour copier)"
      }
    >
      {isWorked ? (
        <>
          <div className="flex items-center justify-between gap-1">
            <span
              className="text-[10px] font-bold truncate"
              style={{ color: role?.color ?? "#e2e8f0" }}
            >
              {role?.name ?? "Poste"}
            </span>
            <div className="flex items-center gap-0.5 shrink-0">
              {hasConflict && (
                <AlertTriangle className="w-3 h-3 text-rose-400" />
              )}
              {shift.isAutoFilledExtra && (
                <span className="text-[8px] font-extrabold px-1 rounded bg-amber-500/30 text-amber-200">
                  AUTO
                </span>
              )}
            </div>
          </div>
          <span className="text-[10px] font-medium text-slate-300 leading-none">
            {shift.startTime}–{shift.endTime}
          </span>
        </>
      ) : (
        <span>{meta.short}</span>
      )}
    </div>
  );
}

interface DroppableCellProps {
  id: string;
  data: DropCellData;
  dropState: "idle" | "valid" | "invalid";
  className: string;
  onClick?: () => void;
  title?: string;
  children: ReactNode;
}

function DroppableCell({
  id,
  data,
  dropState,
  className,
  onClick,
  title,
  children,
}: DroppableCellProps) {
  const { setNodeRef, isOver } = useDroppable({ id, data });

  const overClass = isOver
    ? dropState === "valid"
      ? "ring-2 ring-inset ring-emerald-400 bg-emerald-500/15"
      : dropState === "invalid"
        ? "ring-2 ring-inset ring-rose-500 bg-rose-500/15"
        : ""
    : "";

  return (
    <td
      ref={setNodeRef}
      onClick={onClick}
      title={title}
      className={`${className} ${overClass}`}
    >
      {children}
    </td>
  );
}

export const PlanningByEmployeeView = memo(function PlanningByEmployeeView({
  db,
  weekDates,
  weekShifts,
  rolesMap,
  salleRoles,
  cuisineRoles,
  salleEmployees,
  cuisineEmployees,
  activeServices,
  getHalfDayConfig,
  analytics,
  onCellClick,
  onShiftDrop,
  onShiftDropRejected,
  onOpenEmployeeDetail,
  onOpenAlerts,
}: PlanningByEmployeeViewProps) {
  const [activeShift, setActiveShift] = useState<Shift | null>(null);
  const [isCopyMode, setIsCopyMode] = useState<boolean>(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(KeyboardSensor),
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent): void => {
      setIsCopyMode(e.altKey || e.ctrlKey || e.metaKey);
    };
    window.addEventListener("keydown", handleKey);
    window.addEventListener("keyup", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("keyup", handleKey);
    };
  }, []);

  const handleDragStart = (event: DragStartEvent): void => {
    const shift = event.active.data.current?.shift as Shift | undefined;
    if (shift) {
      setActiveShift(shift);
    }
  };

  const handleDragEnd = (event: DragEndEvent): void => {
    const shift = event.active.data.current?.shift as Shift | undefined;
    const target = event.over?.data.current as DropCellData | undefined;
    setActiveShift(null);

    if (!shift || !target) return;

    const targetEmployee = db.employees.find((e) => e.id === target.employeeId);
    if (!targetEmployee) return;

    const validation = validateShiftDrop({
      shift,
      targetEmployee,
      targetDateIso: target.dateIso,
      targetDayOfWeek: target.dayOfWeek,
      targetService: target.service,
      isSlotOpen: target.isOpen,
      isCopy: isCopyMode,
      allShifts: db.shifts,
      absences: db.absences,
      unavailabilities: db.unavailabilities,
    });

    if (!validation.allowed) {
      if (validation.reason && validation.reason !== "Même créneau.") {
        onShiftDropRejected(validation.reason);
      }
      return;
    }

    onShiftDrop(
      shift,
      target.employeeId,
      target.dateIso,
      target.service,
      isCopyMode,
    );
  };

  const renderSection = (
    title: string,
    deptKey: Department,
    employees: Employee[],
    roles: Role[],
    accentClass: string,
    badgeBg: string,
    Icon: LucideIcon,
  ) => (
    <Fragment key={deptKey}>
      <tr
        className={
          deptKey === "SALLE" ? "bg-indigo-950/35" : "bg-orange-950/30"
        }
      >
        <td
          colSpan={1 + weekDates.length * activeServices.length + 1}
          className="px-4 py-2.5 border-y border-slate-700/80"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className={`p-1.5 rounded-lg border ${badgeBg}`}>
                <Icon className="w-4 h-4" />
              </span>
              <span
                className={`text-xs font-extrabold uppercase tracking-widest ${accentClass}`}
              >
                {title}
              </span>
              <span className="text-[11px] text-slate-400">
                ({employees.length})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {roles.map((r) => (
                <span
                  key={r.id}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border bg-[#0B0F19]/60"
                  style={{ borderColor: `${r.color}55`, color: r.color }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: r.color }}
                  />
                  {r.name}
                </span>
              ))}
            </div>
          </div>
        </td>
      </tr>

      {employees.map((emp) => {
        const totalH = analytics.employeeHours[emp.id] ?? 0;
        const targetH = emp.weeklyContractHours ?? emp.maxHoursPerWeek;
        const pct =
          targetH > 0 ? Math.min(100, Math.round((totalH / targetH) * 100)) : 0;
        const isOverMax = totalH > emp.maxHoursPerWeek;
        const isOverContract =
          emp.status === "CONTRACT" &&
          emp.weeklyContractHours !== null &&
          totalH > emp.weeklyContractHours;
        const sortedSkills = [...emp.skills].sort(
          (a, b) => a.priority - b.priority,
        );
        const primaryRole = sortedSkills[0]
          ? rolesMap[sortedSkills[0].roleId]
          : undefined;
        const empAlerts = analytics.alerts.filter(
          (a) => a.employeeId === emp.id,
        );

        return (
          <tr
            key={emp.id}
            className={`group border-b border-slate-800/70 transition-colors ${
              deptKey === "SALLE"
                ? "bg-[#0F1626]/60 hover:bg-indigo-950/20"
                : "bg-[#14131B]/60 hover:bg-orange-950/15"
            }`}
          >
            <td className="sticky left-0 z-10 bg-[#111827] group-hover:bg-[#161F33] px-3 py-2.5 border-r border-slate-800 min-w-[205px]">
              <div className="flex items-start justify-between gap-2">
                <button
                  onClick={() => onOpenEmployeeDetail(emp.id)}
                  className="text-left min-w-0 hover:opacity-90"
                  title="Ouvrir le mini-planning individuel et gérer les absences"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: primaryRole?.color ?? "#64748B",
                      }}
                    />
                    <span className="text-xs font-semibold text-white truncate underline-offset-2 group-hover:underline">
                      {emp.firstName} {emp.lastName}
                    </span>
                    {emp.status === "EXTRA" ? (
                      <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        EXTRA
                      </span>
                    ) : (
                      <span className="shrink-0 text-[9px] font-medium px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                        {emp.weeklyContractHours}h
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 mt-1">
                    {sortedSkills.slice(0, 2).map((sk, i) => {
                      const role = rolesMap[sk.roleId];
                      if (!role) return null;
                      return (
                        <span
                          key={sk.roleId}
                          className="text-[9px] px-1.5 py-0.2 rounded font-medium"
                          style={{
                            backgroundColor: `${role.color}1F`,
                            color: role.color,
                            border: `1px solid ${role.color}40`,
                          }}
                        >
                          {i + 1}. {role.name}
                        </span>
                      );
                    })}
                  </div>
                </button>
                {empAlerts.length > 0 && (
                  <button
                    onClick={onOpenAlerts}
                    className={`shrink-0 p-1 rounded-md ${
                      empAlerts.some((a) => a.severity === "ERROR")
                        ? "bg-rose-500/20 text-rose-400"
                        : "bg-amber-500/20 text-amber-400"
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </td>

            {weekDates.map((dObj) =>
              activeServices.map((srv) => {
                const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
                if (!cfg.isOpen) {
                  return (
                    <td
                      key={`${dObj.iso}_${srv}`}
                      className="px-1 py-2 border-r border-slate-800/60 bg-slate-950/70 text-center min-w-[92px]"
                    >
                      <span className="text-[10px] font-medium text-slate-600 select-none">
                        Fermé
                      </span>
                    </td>
                  );
                }

                const shift = weekShifts.find(
                  (s) =>
                    s.employeeId === emp.id &&
                    s.date === dObj.iso &&
                    s.service === srv,
                );
                const blockReason = getEmployeeSlotBlockReason(
                  db.absences,
                  db.unavailabilities,
                  emp.id,
                  dObj.iso,
                  dObj.dayOfWeek,
                  srv,
                );

                const dropId = `cell_${emp.id}_${dObj.iso}_${srv}`;
                const dropData: DropCellData = {
                  employeeId: emp.id,
                  dateIso: dObj.iso,
                  dayOfWeek: dObj.dayOfWeek,
                  service: srv,
                  isOpen: true,
                };

                const dropState: "idle" | "valid" | "invalid" = activeShift
                  ? validateShiftDrop({
                      shift: activeShift,
                      targetEmployee: emp,
                      targetDateIso: dObj.iso,
                      targetDayOfWeek: dObj.dayOfWeek,
                      targetService: srv,
                      isSlotOpen: true,
                      isCopy: isCopyMode,
                      allShifts: db.shifts,
                      absences: db.absences,
                      unavailabilities: db.unavailabilities,
                    }).allowed
                    ? "valid"
                    : "invalid"
                  : "idle";

                if (!shift) {
                  const absMeta = blockReason?.absence
                    ? ABSENCE_TYPE_META[blockReason.absence.type]
                    : null;
                  return (
                    <DroppableCell
                      key={`${dObj.iso}_${srv}`}
                      id={dropId}
                      data={dropData}
                      dropState={dropState}
                      onClick={() => onCellClick(emp.id, dObj.iso, srv, null)}
                      title={blockReason?.detail}
                      className="px-1 py-1.5 border-r border-slate-800/60 cursor-pointer hover:bg-slate-800/50 min-w-[92px] transition-colors"
                    >
                      {blockReason ? (
                        <div
                          className={`h-12 rounded-lg border px-1 flex flex-col items-center justify-center gap-0.5 select-none ${
                            absMeta
                              ? absMeta.cellBg
                              : "bg-amber-950/25 border-amber-500/30 border-dashed"
                          }`}
                        >
                          <div className="flex items-center gap-1 text-[10px] font-bold text-slate-200">
                            <Ban className="w-2.5 h-2.5 text-slate-300" />
                            <span>{blockReason.short}</span>
                          </div>
                          <span className="text-[8px] text-slate-400 truncate max-w-full">
                            {blockReason.label}
                          </span>
                        </div>
                      ) : (
                        <div className="h-12 rounded-lg border border-dashed border-transparent hover:border-slate-700 flex items-center justify-center opacity-0 hover:opacity-100">
                          <Plus className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                      )}
                    </DroppableCell>
                  );
                }

                const role = rolesMap[shift.roleId];
                const hasConflict =
                  shift.status === "WORKED" && blockReason !== null;

                return (
                  <DroppableCell
                    key={`${dObj.iso}_${srv}`}
                    id={dropId}
                    data={dropData}
                    dropState={dropState}
                    className="px-1 py-1.5 border-r border-slate-800/60 cursor-pointer min-w-[92px] transition-colors"
                  >
                    <DraggableShiftCard
                      shift={shift}
                      role={role}
                      hasConflict={hasConflict}
                      onClick={() => onCellClick(emp.id, dObj.iso, srv, shift)}
                    />
                  </DroppableCell>
                );
              }),
            )}

            <td className="px-3 py-2.5 min-w-[120px] bg-[#111827] border-l border-slate-800">
              <div className="flex items-center justify-between text-xs font-semibold mb-1">
                <span
                  className={
                    isOverMax
                      ? "text-rose-400"
                      : isOverContract
                        ? "text-amber-400"
                        : "text-white"
                  }
                >
                  {formatHours(totalH)}
                </span>
                <span className="text-[10px] text-slate-400 font-normal">
                  {emp.status === "CONTRACT"
                    ? `/ ${emp.weeklyContractHours}h`
                    : `max ${emp.maxHoursPerWeek}h`}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    isOverMax
                      ? "bg-rose-500"
                      : isOverContract
                        ? "bg-amber-500"
                        : emp.status === "EXTRA"
                          ? "bg-amber-400"
                          : "bg-emerald-500"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              {emp.status === "CONTRACT" && (
                <p className="text-[9px] text-slate-500 mt-1">
                  Repos : {analytics.employeeRestDays[emp.id] ?? 0}j /{" "}
                  {db.settings.minWeeklyRestDays}j
                </p>
              )}
            </td>
          </tr>
        );
      })}
    </Fragment>
  );

  const activeRole = activeShift ? rolesMap[activeShift.roleId] : undefined;

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveShift(null)}
    >
      <div className="bg-[#111827] border border-slate-800 rounded-2xl overflow-hidden shadow-xl print-clean">
        <div className="px-4 py-1.5 bg-[#0B0F19]/80 border-b border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400 no-print">
          <span>
            Astuce : glissez un créneau pour le{" "}
            <strong className="text-slate-200">déplacer</strong> · maintenez{" "}
            <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">
              Alt
            </kbd>{" "}
            ou{" "}
            <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">
              Ctrl
            </kbd>{" "}
            pour <strong className="text-slate-200">copier</strong>.
          </span>
          <span>
            Cliquez sur un employé pour gérer ses absences et indisponibilités.
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#0B0F19] border-b border-slate-800">
                <th
                  rowSpan={2}
                  className="sticky left-0 z-20 bg-[#0B0F19] px-3 py-3 text-xs font-bold uppercase tracking-wider text-slate-400 border-r border-slate-800 min-w-[205px]"
                >
                  Équipe / Polyvalence
                </th>
                {weekDates.map((dObj) => (
                  <th
                    key={dObj.iso}
                    colSpan={activeServices.length}
                    className="px-2 py-2.5 text-center text-xs font-bold text-white border-r border-slate-800"
                  >
                    {dObj.short} {dObj.dayNum} {dObj.monthShort}
                  </th>
                ))}
                <th
                  rowSpan={2}
                  className="px-3 py-3 text-center text-xs font-bold uppercase tracking-wider text-slate-400 border-l border-slate-800 min-w-[120px]"
                >
                  Total
                </th>
              </tr>
              <tr className="bg-[#0F172A] border-b border-slate-800">
                {weekDates.map((dObj) =>
                  activeServices.map((srv) => {
                    const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
                    return (
                      <th
                        key={`${dObj.iso}_${srv}`}
                        className={`px-1 py-1.5 text-center text-[10px] font-semibold border-r border-slate-800/70 ${
                          cfg.isOpen
                            ? "text-slate-300"
                            : "text-slate-600 bg-slate-950/70"
                        }`}
                      >
                        <div>
                          {srv === "MIDI"
                            ? db.settings.operationMode === "CONTINU"
                              ? "Continu"
                              : "Midi"
                            : "Soir"}
                        </div>
                        <div className="text-[9px] font-normal text-slate-500">
                          {cfg.isOpen
                            ? `${cfg.startTime}–${cfg.endTime}`
                            : "Fermé"}
                        </div>
                      </th>
                    );
                  }),
                )}
              </tr>
            </thead>
            <tbody>
              {renderSection(
                "SALLE & BAR",
                "SALLE",
                salleEmployees,
                salleRoles,
                "text-indigo-300",
                "bg-indigo-500/20 text-indigo-300 border-indigo-500/30",
                Wine,
              )}
              {renderSection(
                "CUISINE & PLONGE",
                "CUISINE",
                cuisineEmployees,
                cuisineRoles,
                "text-orange-300",
                "bg-orange-500/20 text-orange-300 border-orange-500/30",
                Utensils,
              )}
            </tbody>
          </table>
        </div>
      </div>

      <DragOverlay>
        {activeShift ? (
          <div
            className="w-[100px] h-12 rounded-lg px-2 py-1 flex flex-col justify-between shadow-2xl border-2 cursor-grabbing"
            style={{
              backgroundColor:
                activeShift.status === "WORKED"
                  ? `${activeRole?.color ?? "#64748B"}33`
                  : "#1e293b",
              borderColor: activeRole?.color ?? "#6366f1",
            }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold text-white truncate">
                {activeShift.status === "WORKED"
                  ? (activeRole?.name ?? "Poste")
                  : STATUS_META[activeShift.status].short}
              </span>
              <span className="text-[8px] font-extrabold px-1 rounded bg-indigo-500 text-white">
                {isCopyMode ? "COPIE" : "MOVE"}
              </span>
            </div>
            <span className="text-[10px] text-slate-200">
              {activeShift.startTime}–{activeShift.endTime}
            </span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
});
