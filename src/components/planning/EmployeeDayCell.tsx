import { useDroppable } from "@dnd-kit/core";
import { Ban, Coffee, HeartPulse, Plus, Umbrella } from "lucide-react";
import { ABSENCE_TYPE_META, type SlotBlockReason } from "../../domain/absences";
import type {
  DateInfo,
  Employee,
  RolesMap,
  ServiceType,
  Shift,
} from "../../types";
import { DraggableShiftCard } from "./DraggableShiftCard";
import {
  type DropCellData,
  resolveDefaultService,
  sortCellShifts,
} from "./employeeGridHelpers";

export interface EmployeeDayCellProps {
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
  onToggleShiftLock?: (shiftId: string) => void;
}

export function EmployeeDayCell({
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
  onToggleShiftLock,
}: EmployeeDayCellProps) {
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

  const sortedShifts = sortCellShifts(shifts);
  const defaultService = resolveDefaultService(activeServices, shifts);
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
      className={`group/cell align-top border-r border-b border-border p-1.5 min-w-[132px] h-[64px] transition-colors relative ${
        isLocked
          ? "bg-subtle/70"
          : !isOpen
            ? "bg-muted/40"
            : isOver
              ? "ring-2 ring-inset ring-blue-500 bg-blue-50/70 dark:bg-blue-500/15"
              : canAdd
                ? "cursor-pointer hover:bg-hover/60"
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
              onToggleLock={onToggleShiftLock}
            />
          );
        })}

        {sortedShifts.length === 0 && !isOpen && (
          <div className="flex-1 flex items-center justify-center text-[10px] text-fg-muted opacity-60 select-none">
            Fermé
          </div>
        )}

        {sortedShifts.length === 0 && isOpen && block && (
          <div
            title={block.detail}
            className={`flex-1 flex items-center justify-center rounded-md border border-l-[3.5px] px-2 py-2 text-[11px] font-semibold select-none ${
              block.kind === "FIXED_REST"
                ? "rp-rest-hatch border-slate-400 dark:border-slate-500 border-l-slate-600 dark:border-l-slate-300 text-fg"
                : block.absence
                  ? ABSENCE_TYPE_META[block.absence.type].cellBg
                  : ABSENCE_TYPE_META.CONGE_PAYE.cellBg
            }`}
          >
            <span
              className={`inline-flex items-center gap-1.5 min-w-0 px-2 py-0.5 rounded-full bg-white/95 dark:bg-slate-900/90 border shadow-sm ${
                block.kind === "FIXED_REST"
                  ? "border-slate-400/80 dark:border-slate-500/80"
                  : block.absence?.type === "CONGE_PAYE"
                    ? "border-fuchsia-300/90 dark:border-fuchsia-400/60"
                    : block.absence?.type === "MALADIE"
                      ? "border-rose-300/90 dark:border-rose-400/60"
                      : "border-violet-300/90 dark:border-violet-400/60"
              }`}
            >
              {block.kind === "FIXED_REST" ? (
                <Coffee className="w-3.5 h-3.5 shrink-0" />
              ) : block.absence?.type === "CONGE_PAYE" ? (
                <Umbrella className="w-3.5 h-3.5 shrink-0" />
              ) : block.absence?.type === "MALADIE" ? (
                <HeartPulse className="w-3.5 h-3.5 shrink-0" />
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
