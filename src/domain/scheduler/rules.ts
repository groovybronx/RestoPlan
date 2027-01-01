import type {
  Database,
  DateInfo,
  Employee,
  ExpectedShiftSlot,
  HalfDayConfig,
  ServiceType,
  Shift,
} from "../../types";
import {
  addDays,
  calculateDailyAmplitudeHours,
  calculateNetShiftHours,
  calculateRestMinutesBetweenShifts,
  formatDateISO,
} from "../../utils/time";
import { isEmployeeBlockedOnSlot } from "../absences";
import { ShiftBook } from "../shiftBook";

export function getSkillPriority(emp: Employee, roleId: string): number {
  return emp.skills.find((sk) => sk.roleId === roleId)?.priority ?? 99;
}

export function getContractTarget(emp: Employee): number {
  return emp.weeklyContractHours && emp.weeklyContractHours > 0
    ? emp.weeklyContractHours
    : emp.maxHoursPerWeek;
}

export function getEffectiveShiftHours(db: Database, shift: Shift): number {
  return calculateNetShiftHours(shift, db.settings);
}

export function getEffectiveSlotHours(
  db: Database,
  cfg: HalfDayConfig,
): number {
  return calculateNetShiftHours(cfg, db.settings);
}

export function resolveSlotTiming(
  cfg: HalfDayConfig,
  expectedSlot: ExpectedShiftSlot | undefined,
  db: Database,
): {
  startTime: string;
  endTime: string;
  breakMinutes: number | undefined;
  dur: number;
} {
  const startTime = expectedSlot?.startTime ?? cfg.startTime;
  const endTime = expectedSlot?.endTime ?? cfg.endTime;
  const breakMinutes = expectedSlot?.breakMinutes;
  const dur = calculateNetShiftHours(
    { startTime, endTime, breakMinutes },
    db.settings,
  );
  return { startTime, endTime, breakMinutes, dur };
}

export function violatesDailyAmplitudeRule(
  db: Database,
  book: ShiftBook,
  employeeId: string,
  dateIso: string,
  startTime: string,
  endTime: string,
): boolean {
  if (!db.settings.enableDailyAmplitudeRule) return false;
  const dayShifts: Array<{ startTime: string; endTime: string }> = [
    { startTime, endTime },
  ];
  const otherMidi = book.findWorked(employeeId, dateIso, "MIDI");
  const otherSoir = book.findWorked(employeeId, dateIso, "SOIR");
  if (otherMidi) dayShifts.push(otherMidi);
  if (otherSoir) dayShifts.push(otherSoir);
  return (
    calculateDailyAmplitudeHours(dayShifts) > db.settings.maxDailyAmplitudeHours
  );
}

export function violatesDailyRestRule(
  db: Database,
  book: ShiftBook,
  employeeId: string,
  dObj: DateInfo,
  service: ServiceType,
  startTime: string,
  endTime: string,
): boolean {
  if (!db.settings.enableDailyRestRule) return false;
  const minRestMinutes = db.settings.minDailyRestHours * 60;

  if (service === "MIDI") {
    const prevDateIso = formatDateISO(addDays(dObj.date, -1));
    const prevSoir = book.findWorked(employeeId, prevDateIso, "SOIR");
    if (
      prevSoir &&
      calculateRestMinutesBetweenShifts(
        prevSoir.startTime,
        prevSoir.endTime,
        startTime,
      ) < minRestMinutes
    ) {
      return true;
    }
  }

  if (service === "SOIR") {
    const nextDateIso = formatDateISO(addDays(dObj.date, 1));
    const nextMidi = book.findWorked(employeeId, nextDateIso, "MIDI");
    if (
      nextMidi &&
      calculateRestMinutesBetweenShifts(
        startTime,
        endTime,
        nextMidi.startTime,
      ) < minRestMinutes
    ) {
      return true;
    }
  }

  return false;
}

export function canEmployeeWorkSlotBase(
  db: Database,
  book: ShiftBook,
  emp: Employee,
  dObj: DateInfo,
  service: ServiceType,
  roleId: string,
  startTime: string,
  endTime: string,
  slotDur: number,
): boolean {
  if (book.isBooked(emp.id, dObj.iso, service)) return false;
  if (
    isEmployeeBlockedOnSlot(
      db.absences,
      emp.id,
      dObj.iso,
      dObj.dayOfWeek,
      emp.fixedSchedule,
      service,
    )
  ) {
    return false;
  }
  if (!emp.skills.some((sk) => sk.roleId === roleId)) return false;
  if (book.dailyHours(emp.id, dObj.iso) + slotDur > emp.maxHoursPerDay) {
    return false;
  }
  if (
    violatesDailyRestRule(db, book, emp.id, dObj, service, startTime, endTime)
  ) {
    return false;
  }
  if (
    violatesDailyAmplitudeRule(db, book, emp.id, dObj.iso, startTime, endTime)
  ) {
    return false;
  }
  return true;
}
