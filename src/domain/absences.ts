import type {
  Absence,
  AbsenceType,
  Employee,
  EmployeeFixedSchedule,
  ServiceType,
  Shift,
} from "../types";
import { formatServiceLabel } from "../utils/time";

export interface AbsenceMetaItem {
  label: string;
  short: string;
  badge: string;
  cellBg: string;
}

export const ABSENCE_TYPE_META: Record<AbsenceType, AbsenceMetaItem> = {
  CONGE_PAYE: {
    label: "Congés payés",
    short: "CP",
    badge:
      "bg-fuchsia-100 text-fuchsia-950 border-fuchsia-400 dark:bg-fuchsia-500/25 dark:text-fuchsia-100 dark:border-fuchsia-400/50",
    cellBg:
      "rp-cp-hatch border-fuchsia-400 dark:border-fuchsia-400/50 border-l-fuchsia-600 dark:border-l-fuchsia-400 text-fuchsia-950 dark:text-fuchsia-100",
  },
  MALADIE: {
    label: "Arrêt maladie",
    short: "AM",
    badge:
      "bg-rose-100 text-rose-950 border-rose-400 dark:bg-rose-500/25 dark:text-rose-100 dark:border-rose-400/50",
    cellBg:
      "rp-am-hatch border-rose-400 dark:border-rose-400/50 border-l-rose-600 dark:border-l-rose-400 text-rose-950 dark:text-rose-100",
  },
  REPOS_EXC: {
    label: "Repos exceptionnel",
    short: "RE",
    badge:
      "bg-violet-100 text-violet-950 border-violet-400 dark:bg-violet-500/25 dark:text-violet-100 dark:border-violet-400/50",
    cellBg:
      "rp-re-hatch border-violet-400 dark:border-violet-400/50 border-l-violet-600 dark:border-l-violet-400 text-violet-950 dark:text-violet-100",
  },
};

export interface SlotBlockReason {
  kind: "ABSENCE" | "FIXED_REST";
  short: string;
  label: string;
  detail: string;
  absence?: Absence;
}

export function getEmployeeAbsenceForDate(
  absences: Absence[],
  employeeId: string,
  dateIso: string,
): Absence | undefined {
  return absences.find(
    (a) =>
      a.employeeId === employeeId &&
      a.startDate <= dateIso &&
      dateIso <= a.endDate,
  );
}

/**
 * Returns true if the employee has an explicit REST entry in their fixed schedule
 * on the given dayOfWeek and service (or on every provided activeService when
 * `service` is omitted).
 */
export function isFixedRestOnSlot(
  fixedSchedule: EmployeeFixedSchedule | undefined,
  dayOfWeek: number,
  service?: ServiceType,
  activeServices: readonly ServiceType[] = ["MIDI", "SOIR"],
): boolean {
  if (!fixedSchedule || fixedSchedule.shifts.length === 0) return false;
  if (service !== undefined) {
    return fixedSchedule.shifts.some(
      (s) =>
        s.dayOfWeek === dayOfWeek &&
        s.service === service &&
        s.status === "REST",
    );
  }
  if (activeServices.length === 0) return false;
  return activeServices.every((srv) =>
    fixedSchedule.shifts.some(
      (s) =>
        s.dayOfWeek === dayOfWeek && s.service === srv && s.status === "REST",
    ),
  );
}

export function getEmployeeSlotBlockReason(
  absences: Absence[],
  employeeId: string,
  dateIso: string,
  dayOfWeek: number,
  fixedSchedule?: EmployeeFixedSchedule,
  service?: ServiceType,
  activeServices?: readonly ServiceType[],
): SlotBlockReason | null {
  const absence = getEmployeeAbsenceForDate(absences, employeeId, dateIso);
  if (absence) {
    const meta = ABSENCE_TYPE_META[absence.type];
    return {
      kind: "ABSENCE",
      short: meta.short,
      label: meta.label,
      detail: absence.note
        ? `${meta.label} (${absence.note})`
        : `${meta.label} (${absence.startDate} → ${absence.endDate})`,
      absence,
    };
  }

  if (isFixedRestOnSlot(fixedSchedule, dayOfWeek, service, activeServices)) {
    return {
      kind: "FIXED_REST",
      short: "RF",
      label: "Repos fixe",
      detail:
        service !== undefined
          ? `Repos fixe (${formatServiceLabel(service)})`
          : "Jour de repos fixe",
    };
  }

  return null;
}

export function isEmployeeBlockedOnSlot(
  absences: Absence[],
  employeeId: string,
  dateIso: string,
  dayOfWeek: number,
  fixedSchedule?: EmployeeFixedSchedule,
  service?: ServiceType,
  activeServices?: readonly ServiceType[],
): boolean {
  return (
    getEmployeeSlotBlockReason(
      absences,
      employeeId,
      dateIso,
      dayOfWeek,
      fixedSchedule,
      service,
      activeServices,
    ) !== null
  );
}

export interface DropValidationResult {
  allowed: boolean;
  reason?: string;
}

export interface DropValidationParams {
  shift: Shift;
  targetEmployee: Employee;
  targetDateIso: string;
  targetDayOfWeek: number;
  targetService: ServiceType;
  isSlotOpen: boolean;
  isCopy: boolean;
  allShifts: Shift[];
  absences: Absence[];
}

export function validateShiftDrop({
  shift,
  targetEmployee,
  targetDateIso,
  targetDayOfWeek,
  targetService,
  isSlotOpen,
  isCopy,
  allShifts,
  absences,
}: DropValidationParams): DropValidationResult {
  if (!isSlotOpen) {
    return { allowed: false, reason: "Ce service est fermé." };
  }

  const sameCell =
    shift.employeeId === targetEmployee.id &&
    shift.date === targetDateIso &&
    shift.service === targetService;

  if (sameCell && !isCopy) {
    return { allowed: false, reason: "Même créneau." };
  }

  if (shift.status === "WORKED") {
    const block = getEmployeeSlotBlockReason(
      absences,
      targetEmployee.id,
      targetDateIso,
      targetDayOfWeek,
      targetEmployee.fixedSchedule,
      targetService,
    );
    if (block) {
      return {
        allowed: false,
        reason: `${targetEmployee.firstName} est indisponible : ${block.detail}.`,
      };
    }

    const hasRole = targetEmployee.skills.some(
      (sk) => sk.roleId === shift.roleId,
    );
    if (!hasRole) {
      return {
        allowed: false,
        reason: `${targetEmployee.firstName} n'a pas le poste requis.`,
      };
    }
  }

  const occupied = allShifts.some(
    (s) =>
      s.employeeId === targetEmployee.id &&
      s.date === targetDateIso &&
      s.service === targetService &&
      (isCopy || s.id !== shift.id),
  );
  if (occupied) {
    return {
      allowed: false,
      reason: `${targetEmployee.firstName} a déjà un créneau sur ce service.`,
    };
  }

  return { allowed: true };
}
