import type {
  DateInfo,
  Department,
  Employee,
  ScheduleAnalytics,
  ServiceType,
  Shift,
  UnderstaffedSlot,
} from "../../types";
import { calculateDurationHours } from "../../utils/time";

export interface DropCellData {
  employeeId: string;
  dateIso: string;
  dayOfWeek: number;
  isOpen: boolean;
  isLocked: boolean;
}

export type DragPayload =
  { kind: "shift"; shift: Shift } | { kind: "vacant"; slot: UnderstaffedSlot };

export interface DailyGridSummary {
  iso: string;
  count: number;
  hours: number;
}

export interface PlanningGridMetrics {
  shiftsByEmpDate: Map<string, Shift[]>;
  conflictKeys: Set<string>;
  vacantByDate: Map<string, UnderstaffedSlot[]>;
  dailySummary: DailyGridSummary[];
  totalWeekHours: number;
  totalVacantCount: number;
}

export function getInitials(
  emp: Pick<Employee, "firstName" | "lastName">,
): string {
  const f = emp.firstName.trim().charAt(0).toUpperCase();
  const l = emp.lastName.trim().charAt(0).toUpperCase();
  return `${f}${l}` || "?";
}

export function getAvatarTone(department: Department): string {
  return department === "CUISINE"
    ? "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30"
    : "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/30";
}

export function sortCellShifts(shifts: readonly Shift[]): Shift[] {
  return [...shifts].sort((a, b) =>
    a.service === b.service
      ? a.startTime.localeCompare(b.startTime)
      : a.service === "MIDI"
        ? -1
        : 1,
  );
}

export function resolveDefaultService(
  activeServices: readonly ServiceType[],
  existingShifts: readonly Shift[],
): ServiceType {
  return activeServices.includes("MIDI")
    ? existingShifts.some((s) => s.service === "MIDI") &&
      activeServices.includes("SOIR")
      ? "SOIR"
      : "MIDI"
    : (activeServices[0] ?? "MIDI");
}

export function buildPlanningGridMetrics(
  weekDates: readonly DateInfo[],
  weekShifts: readonly Shift[],
  analytics: Pick<ScheduleAnalytics, "alerts" | "understaffedSlots">,
  hiddenEmployeeIds?: ReadonlySet<string>,
): PlanningGridMetrics {
  const shiftsByEmpDate = new Map<string, Shift[]>();
  for (const s of weekShifts) {
    const key = `${s.employeeId}_${s.date}`;
    const list = shiftsByEmpDate.get(key);
    if (list) list.push(s);
    else shiftsByEmpDate.set(key, [s]);
  }

  const conflictKeys = new Set<string>();
  for (const alert of analytics.alerts) {
    if (alert.employeeId && alert.date && alert.service) {
      conflictKeys.add(`${alert.employeeId}_${alert.date}_${alert.service}`);
    }
  }

  const vacantByDate = new Map<string, UnderstaffedSlot[]>();
  let totalVacantCount = 0;
  for (const slot of analytics.understaffedSlots) {
    totalVacantCount += slot.missing;
    const list = vacantByDate.get(slot.dateIso);
    if (list) list.push(slot);
    else vacantByDate.set(slot.dateIso, [slot]);
  }

  const dailySummary: DailyGridSummary[] = weekDates.map((d) => {
    const empSet = new Set<string>();
    let hours = 0;
    for (const s of weekShifts) {
      if (
        s.date === d.iso &&
        s.status === "WORKED" &&
        !hiddenEmployeeIds?.has(s.employeeId)
      ) {
        empSet.add(s.employeeId);
        hours += calculateDurationHours(s.startTime, s.endTime);
      }
    }
    return { iso: d.iso, count: empSet.size, hours };
  });

  const totalWeekHours = dailySummary.reduce((acc, d) => acc + d.hours, 0);

  return {
    shiftsByEmpDate,
    conflictKeys,
    vacantByDate,
    dailySummary,
    totalWeekHours,
    totalVacantCount,
  };
}
