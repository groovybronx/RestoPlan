import type {
  DateInfo,
  RolesMap,
  ServiceType,
  UnderstaffedSlot,
} from "../../types";
import { formatHoursHHMM } from "../../utils/time";
import { DraggableVacantChip } from "./DraggableVacantChip";

export interface VacantSlotsRowProps {
  weekDates: DateInfo[];
  todayIso: string;
  vacantByDate: ReadonlyMap<string, UnderstaffedSlot[]>;
  totalVacantCount: number;
  totalNeededHours: number;
  totalPlannedHours: number;
  rolesMap: RolesMap;
  lockedDateSet: ReadonlySet<string>;
  isWeekPublished: boolean;
  onQuickAssignSlot: (
    roleId: string,
    dateIso: string,
    service: ServiceType,
  ) => void;
}

export function VacantSlotsRow({
  weekDates,
  todayIso,
  vacantByDate,
  totalVacantCount,
  totalNeededHours,
  totalPlannedHours,
  rolesMap,
  lockedDateSet,
  isWeekPublished,
  onQuickAssignSlot,
}: VacantSlotsRowProps) {
  return (
    <tr className="bg-subtle/50">
      <th
        scope="row"
        className="sticky left-0 z-10 bg-surface border-r border-b border-border px-3 py-2 text-left"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 text-blue-600 dark:bg-blue-500/15 dark:border-blue-500/30 dark:text-blue-300 text-[10px] font-bold flex items-center justify-center shrink-0">
            N/A
          </div>
          <div>
            <div className="text-[12px] font-semibold text-fg">
              Non assignés
            </div>
            <div className="text-[10px] text-fg-muted">
              {totalVacantCount} poste(s) vacant(s)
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
              isToday ? { backgroundColor: "var(--rp-today-bg)" } : undefined
            }
            className="border-r border-b border-border p-1.5 align-top"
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
      <td className="sticky right-0 z-10 bg-surface border-l border-b border-border px-3 py-2 text-right font-semibold text-fg-muted tabular-nums">
        {formatHoursHHMM(Math.max(0, totalNeededHours - totalPlannedHours))}
      </td>
    </tr>
  );
}
