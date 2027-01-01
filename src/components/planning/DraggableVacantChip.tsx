import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Moon, Sun } from "lucide-react";
import { FALLBACK_ROLE_COLOR } from "../../styles/palette";
import type { Role, UnderstaffedSlot } from "../../types";
import { formatServiceLabel } from "../../utils/time";
import type { DragPayload } from "./employeeGridHelpers";

export interface DraggableVacantChipProps {
  slot: UnderstaffedSlot;
  role: Role | undefined;
  isLocked: boolean;
  onClick: () => void;
}

export function DraggableVacantChip({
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

  const color = role?.color ?? FALLBACK_ROLE_COLOR;
  const firstExpected = slot.expectedShifts?.[0];
  const timeHint = firstExpected
    ? `${firstExpected.startTime}–${firstExpected.endTime}`
    : null;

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
          : `${slot.missing} ${role?.name ?? "poste"}(s) vacant(s) (${formatServiceLabel(slot.service)}${timeHint ? ` ${timeHint}` : ""}) — Cliquer pour assigner ou glisser vers un employé`
      }
      className={`rounded-md border border-dashed px-2 py-1 text-[10px] font-medium flex items-center justify-between gap-1 select-none transition-colors ${
        isLocked
          ? "cursor-not-allowed opacity-60"
          : "cursor-grab active:cursor-grabbing hover:bg-hover"
      }`}
    >
      <span className="flex flex-col min-w-0">
        <span className="flex items-center gap-1 truncate text-fg">
          {slot.service === "MIDI" ? (
            <Sun className="w-2.5 h-2.5 text-amber-500 shrink-0" />
          ) : (
            <Moon className="w-2.5 h-2.5 text-indigo-500 shrink-0" />
          )}
          <span className="truncate">{role?.name ?? "Poste"}</span>
        </span>
        {timeHint && (
          <span className="text-[9px] text-fg-muted tabular-nums pl-3.5">
            {timeHint}
          </span>
        )}
      </span>
      <span className="font-bold text-rose-600 dark:text-rose-400 shrink-0 tabular-nums">
        -{slot.missing}
      </span>
    </div>
  );
}
