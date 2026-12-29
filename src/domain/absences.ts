import type {
  Absence,
  AbsenceType,
  Employee,
  RecurringUnavailability,
  ServiceType,
  Shift,
} from "../types";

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
    badge: "bg-sky-500/20 text-sky-800 dark:text-sky-300 border-sky-500/35",
    cellBg: "bg-sky-950/30 border-sky-500/30",
  },
  MALADIE: {
    label: "Arrêt maladie",
    short: "AM",
    badge: "bg-rose-500/20 text-rose-800 dark:text-rose-300 border-rose-500/35",
    cellBg: "bg-rose-950/30 border-rose-500/30",
  },
  REPOS_EXC: {
    label: "Repos exceptionnel",
    short: "RE",
    badge: "bg-violet-500/20 text-violet-300 border-violet-500/35",
    cellBg: "bg-violet-950/30 border-violet-500/30",
  },
};

export interface SlotBlockReason {
  kind: "ABSENCE" | "UNAVAILABLE";
  short: string;
  label: string;
  detail: string;
  absence?: Absence;
  unavailability?: RecurringUnavailability;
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

export function getEmployeeUnavailabilityForSlot(
  unavailabilities: RecurringUnavailability[],
  employeeId: string,
  dayOfWeek: number,
  service: ServiceType,
): RecurringUnavailability | undefined {
  return unavailabilities.find(
    (u) =>
      u.employeeId === employeeId &&
      u.dayOfWeek === dayOfWeek &&
      u.service === service,
  );
}

export function getEmployeeSlotBlockReason(
  absences: Absence[],
  unavailabilities: RecurringUnavailability[],
  employeeId: string,
  dateIso: string,
  dayOfWeek: number,
  service: ServiceType,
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

  const unavailability = getEmployeeUnavailabilityForSlot(
    unavailabilities,
    employeeId,
    dayOfWeek,
    service,
  );
  if (unavailability) {
    const srvLabel = service === "MIDI" ? "midi" : "soir";
    return {
      kind: "UNAVAILABLE",
      short: "IND",
      label: "Indisponible",
      detail: unavailability.note
        ? `Indisponible récurrent (${srvLabel} : ${unavailability.note})`
        : `Indisponible récurrent (${srvLabel})`,
      unavailability,
    };
  }

  return null;
}

export function isEmployeeBlockedOnSlot(
  absences: Absence[],
  unavailabilities: RecurringUnavailability[],
  employeeId: string,
  dateIso: string,
  dayOfWeek: number,
  service: ServiceType,
): boolean {
  return (
    getEmployeeSlotBlockReason(
      absences,
      unavailabilities,
      employeeId,
      dateIso,
      dayOfWeek,
      service,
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
  unavailabilities: RecurringUnavailability[];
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
  unavailabilities,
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
      unavailabilities,
      targetEmployee.id,
      targetDateIso,
      targetDayOfWeek,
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
