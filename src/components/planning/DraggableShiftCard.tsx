import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertCircle,
  Coffee,
  HeartPulse,
  Moon,
  Sun,
  Umbrella,
} from "lucide-react";
import { STATUS_META } from "../../data/defaults";
import {
  FALLBACK_ROLE_COLOR,
  getRoleCardTintStyle,
} from "../../styles/palette";
import type { Role, Shift } from "../../types";
import { calculateDurationHours, formatHours } from "../../utils/time";
import type { DragPayload } from "./employeeGridHelpers";

export interface DraggableShiftCardProps {
  shift: Shift;
  role: Role | undefined;
  hasConflict: boolean;
  isLocked: boolean;
  onClick: () => void;
}

export function DraggableShiftCard({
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
  const color = role?.color ?? FALLBACK_ROLE_COLOR;
  const duration = isWorked
    ? calculateDurationHours(shift.startTime, shift.endTime)
    : 0;

  const style = isWorked
    ? {
        transform: CSS.Translate.toString(transform),
        opacity: isDragging ? 0.35 : 1,
        ...getRoleCardTintStyle(color, { hasConflict, borderAlpha: "55" }),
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
            <span className="font-bold text-fg tabular-nums truncate">
              {shift.startTime} - {shift.endTime}
            </span>
            <span className="text-[10px] font-medium text-fg-secondary tabular-nums shrink-0">
              {formatHours(duration)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1 mt-0.5">
            <span className="text-[10px] text-fg-secondary truncate flex items-center gap-1">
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
          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
            {shift.status === "CP" ? (
              <Umbrella className="w-3 h-3 shrink-0" />
            ) : shift.status === "AM" ? (
              <HeartPulse className="w-3 h-3 shrink-0" />
            ) : (
              <Coffee className="w-3 h-3 shrink-0" />
            )}
            <span className="truncate">{meta.label}</span>
          </span>
          <span className="px-1 py-0.5 rounded bg-black/10 dark:bg-white/15 text-[9px] font-bold leading-none shrink-0">
            {shift.service === "MIDI" ? "M" : "S"}
          </span>
        </>
      )}
    </div>
  );
}
