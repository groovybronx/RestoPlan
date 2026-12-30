import { formatHours } from "../../utils/time";
import type { DailyGridSummary } from "./employeeGridHelpers";

export interface PlanningGridFooterProps {
  dailySummary: readonly DailyGridSummary[];
  todayIso: string;
  totalWeekHours: number;
}

export function PlanningGridFooter({
  dailySummary,
  todayIso,
  totalWeekHours,
}: PlanningGridFooterProps) {
  return (
    <tfoot className="sticky bottom-0 z-20 bg-surface shadow-[0_-1px_0_var(--rp-border)]">
      <tr>
        <th
          scope="row"
          className="sticky left-0 z-30 bg-surface border-r border-t border-border px-3 py-2.5 text-left text-[12px] font-semibold text-fg"
        >
          Heures travaillées
        </th>
        {dailySummary.map((day) => {
          const isToday = day.iso === todayIso;
          return (
            <td
              key={day.iso}
              style={
                isToday ? { backgroundColor: "var(--rp-today-bg)" } : undefined
              }
              className="bg-surface border-r border-t border-border px-2 py-2.5 text-center"
            >
              <div className="flex items-center justify-center gap-2 text-[11px] tabular-nums">
                <span className="text-fg-muted">{day.count} pers.</span>
                <span className="font-bold text-fg">
                  {formatHours(day.hours)}
                </span>
              </div>
            </td>
          );
        })}
        <td className="sticky right-0 z-30 bg-surface border-l border-t border-border px-3 py-2.5 text-right text-[12px] font-bold text-fg tabular-nums">
          {formatHours(totalWeekHours)}
        </td>
      </tr>
    </tfoot>
  );
}
