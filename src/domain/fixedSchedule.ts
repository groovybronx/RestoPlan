import type {
  Database,
  DateInfo,
  Employee,
  EmployeeFixedSchedule,
  EmployeeFixedShift,
  RolesMap,
  ServiceType,
  Shift,
} from "../types";
import { formatDateISO, generateId, parseISODate } from "../utils/time";
import { getEmployeeAbsenceForDate, isFixedRestDay } from "./absences";
import type { HalfDayConfigGetter } from "./analytics";

export type FixedScheduleConflictReason =
  | "ABSENCE"
  | "CLOSED_SLOT"
  | "MISSING_ROLE"
  | "FIXED_REST_DAY"
  | "EXISTING_NON_WORKED";

export interface FixedScheduleConflict {
  employeeId: string;
  employeeName: string;
  dateIso: string;
  dayOfWeek: number;
  service: ServiceType;
  reason: FixedScheduleConflictReason;
  detail: string;
}

export interface FixedScheduleContradiction {
  dayOfWeek: number;
  service: ServiceType;
  reason: "FIXED_REST_DAY" | "MISSING_ROLE";
  roleId?: string;
}

export interface FixedSchedulePreview {
  employeeIds: string[];
  toInsert: Shift[];
  replacedShiftIds: string[];
  conflicts: FixedScheduleConflict[];
}

export function getFixedScheduleContradictions(
  employee: Employee,
  rolesMap: RolesMap,
): FixedScheduleContradiction[] {
  const schedule = employee.fixedSchedule;
  if (!schedule) return [];

  const result: FixedScheduleContradiction[] = [];
  for (const fs of schedule.shifts) {
    if (fs.status === "WORKED" && !rolesMap[fs.roleId]) {
      result.push({
        dayOfWeek: fs.dayOfWeek,
        service: fs.service,
        reason: "MISSING_ROLE",
        roleId: fs.roleId,
      });
    }
    if (
      fs.status === "WORKED" &&
      isFixedRestDay(employee.fixedRestDays, fs.dayOfWeek)
    ) {
      result.push({
        dayOfWeek: fs.dayOfWeek,
        service: fs.service,
        reason: "FIXED_REST_DAY",
      });
    }
  }
  return result;
}

/**
 * Extracts an employee's WORKED and REST shifts from a given week into a reusable
 * EmployeeFixedSchedule. CP and AM shifts are intentionally ignored.
 */
export function captureEmployeeFixedSchedule(
  shifts: readonly Shift[],
  weekDateSet: ReadonlySet<string>,
  employeeId: string,
  autoApplyOnAutoSchedule = false,
): EmployeeFixedSchedule {
  const captured: EmployeeFixedShift[] = [];
  for (const s of shifts) {
    if (s.employeeId !== employeeId) continue;
    if (!weekDateSet.has(s.date)) continue;
    if (s.status !== "WORKED" && s.status !== "REST") continue;

    const date = parseISODate(s.date);
    const jsDay = date.getDay();
    const dayOfWeek = jsDay === 0 ? 6 : jsDay - 1;

    const entry: EmployeeFixedShift = {
      dayOfWeek,
      service: s.service,
      roleId: s.roleId,
      department: s.department,
      startTime: s.startTime,
      endTime: s.endTime,
      status: s.status,
    };
    if (s.breakMinutes !== undefined) {
      entry.breakMinutes = s.breakMinutes;
    }
    captured.push(entry);
  }

  captured.sort((a, b) =>
    a.dayOfWeek !== b.dayOfWeek
      ? a.dayOfWeek - b.dayOfWeek
      : a.service === b.service
        ? 0
        : a.service === "MIDI"
          ? -1
          : 1,
  );

  return {
    autoApplyOnAutoSchedule,
    shifts: captured,
  };
}

export function previewFixedScheduleApplication(params: {
  db: Database;
  employeeIds: readonly string[];
  weekDates: readonly DateInfo[];
  activeMonday: Date;
  activeServices: readonly ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  lockAppliedShifts: boolean;
  skipExistingSlots?: boolean;
}): FixedSchedulePreview {
  const {
    db,
    employeeIds,
    weekDates,
    activeMonday,
    activeServices,
    getHalfDayConfig,
    lockAppliedShifts,
    skipExistingSlots = false,
  } = params;

  const targetEmpSet = new Set(employeeIds);
  const weekDateSet = new Set(weekDates.map((d) => d.iso));
  const activeServiceSet = new Set(activeServices);
  const roleMap = new Map(db.roles.map((r) => [r.id, r]));
  const weekKey = formatDateISO(activeMonday);

  const dateByDayOfWeek = new Map<number, DateInfo>();
  for (const d of weekDates) {
    dateByDayOfWeek.set(d.dayOfWeek, d);
  }

  // Index existing shifts on the target week for target employees
  const existingByEmpDateService = new Map<string, Shift>();
  const existingShiftIdsToReplace = new Set<string>();
  for (const s of db.shifts) {
    if (!targetEmpSet.has(s.employeeId)) continue;
    if (!weekDateSet.has(s.date)) continue;
    const key = `${s.employeeId}|${s.date}|${s.service}`;
    existingByEmpDateService.set(key, s);
    // Never automatically replace CP or AM shifts
    if (!skipExistingSlots && (s.status === "WORKED" || s.status === "REST")) {
      existingShiftIdsToReplace.add(s.id);
    }
  }

  const toInsert: Shift[] = [];
  const conflicts: FixedScheduleConflict[] = [];

  for (const empId of employeeIds) {
    const emp = db.employees.find((e) => e.id === empId);
    if (!emp?.fixedSchedule || emp.fixedSchedule.shifts.length === 0) continue;
    const empName = `${emp.firstName} ${emp.lastName}`;

    for (const fs of emp.fixedSchedule.shifts) {
      if (!activeServiceSet.has(fs.service)) continue;
      const dObj = dateByDayOfWeek.get(fs.dayOfWeek);
      if (!dObj) continue;

      const slotKey = `${emp.id}|${dObj.iso}|${fs.service}`;
      const existing = existingByEmpDateService.get(slotKey);

      if (existing && (existing.status === "CP" || existing.status === "AM")) {
        conflicts.push({
          employeeId: emp.id,
          employeeName: empName,
          dateIso: dObj.iso,
          dayOfWeek: fs.dayOfWeek,
          service: fs.service,
          reason: "EXISTING_NON_WORKED",
          detail: `${existing.status} déjà posé`,
        });
        continue;
      }

      if (skipExistingSlots && existing) {
        continue;
      }

      if (fs.status === "WORKED") {
        const role = roleMap.get(fs.roleId);
        if (!role) {
          conflicts.push({
            employeeId: emp.id,
            employeeName: empName,
            dateIso: dObj.iso,
            dayOfWeek: fs.dayOfWeek,
            service: fs.service,
            reason: "MISSING_ROLE",
            detail: "Poste supprimé ou introuvable",
          });
          continue;
        }

        const cfg = getHalfDayConfig(fs.dayOfWeek, fs.service);
        if (!cfg.isOpen) {
          conflicts.push({
            employeeId: emp.id,
            employeeName: empName,
            dateIso: dObj.iso,
            dayOfWeek: fs.dayOfWeek,
            service: fs.service,
            reason: "CLOSED_SLOT",
            detail: "Service fermé",
          });
          continue;
        }

        if (getEmployeeAbsenceForDate(db.absences, emp.id, dObj.iso)) {
          conflicts.push({
            employeeId: emp.id,
            employeeName: empName,
            dateIso: dObj.iso,
            dayOfWeek: fs.dayOfWeek,
            service: fs.service,
            reason: "ABSENCE",
            detail: "Absence déclarée",
          });
          continue;
        }

        if (isFixedRestDay(emp.fixedRestDays, fs.dayOfWeek)) {
          conflicts.push({
            employeeId: emp.id,
            employeeName: empName,
            dateIso: dObj.iso,
            dayOfWeek: fs.dayOfWeek,
            service: fs.service,
            reason: "FIXED_REST_DAY",
            detail: "Jour de repos fixe du profil",
          });
          continue;
        }

        const shift: Shift = {
          id: generateId("sh_fix"),
          weekKey,
          date: dObj.iso,
          service: fs.service,
          employeeId: emp.id,
          roleId: role.id,
          department: role.department,
          startTime: fs.startTime,
          endTime: fs.endTime,
          status: "WORKED",
          isLocked: lockAppliedShifts ? true : undefined,
        };
        if (fs.breakMinutes !== undefined) {
          shift.breakMinutes = fs.breakMinutes;
        }
        toInsert.push(shift);
      } else {
        // Explicit REST slot
        const shift: Shift = {
          id: generateId("sh_fix"),
          weekKey,
          date: dObj.iso,
          service: fs.service,
          employeeId: emp.id,
          roleId: fs.roleId,
          department: fs.department,
          startTime: fs.startTime,
          endTime: fs.endTime,
          status: "REST",
          isLocked: lockAppliedShifts ? true : undefined,
        };
        toInsert.push(shift);
      }
    }
  }

  return {
    employeeIds: [...employeeIds],
    toInsert,
    replacedShiftIds: [...existingShiftIdsToReplace],
    conflicts,
  };
}

export function applyFixedScheduleToShifts(
  existingShifts: readonly Shift[],
  preview: FixedSchedulePreview,
): Shift[] {
  const replacedSet = new Set(preview.replacedShiftIds);
  return [
    ...existingShifts.filter((s) => !replacedSet.has(s.id)),
    ...preview.toInsert,
  ];
}
