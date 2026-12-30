import type { Absence, Employee, ServiceType, Settings, Shift } from "../types";
import {
  addDays,
  calculateDailyAmplitudeHours,
  calculateEffectiveDurationHours,
  formatDateISO,
  parseISODate,
  parseTimeToMinutes,
  resolveShiftBreakMinutes,
} from "../utils/time";
import { getEmployeeSlotBlockReason } from "./absences";

export interface RankedCandidate {
  employee: Employee;
  hasSkill: boolean;
  priority: number;
  blocked: boolean;
  reasons: string[];
  weeklyHours: number;
  contractDeficit: number; // positive = hours needed to reach contract target
  isOverContract: boolean;
}

export interface RankCandidatesParams {
  employees: Employee[];
  allShifts: Shift[];
  absences: Absence[];
  settings: Settings;
  dateIso: string;
  dayOfWeek: number;
  service: ServiceType;
  roleId: string;
  startTime: string;
  endTime: string;
}

function getEffectiveHours(
  startTime: string,
  endTime: string,
  shiftBreakMinutes: number | undefined,
  settings: Settings,
): number {
  const breakMinutes = resolveShiftBreakMinutes(
    shiftBreakMinutes,
    settings.enableMealBreak,
    settings.defaultBreakMinutes,
  );
  return calculateEffectiveDurationHours(startTime, endTime, breakMinutes);
}

function getWeekDateSet(dateIso: string): Set<string> {
  const d = parseISODate(dateIso);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = addDays(d, diff);
  const set = new Set<string>();
  for (let i = 0; i < 7; i++) {
    set.add(formatDateISO(addDays(monday, i)));
  }
  return set;
}

function getRestMinutesBetweenSoirAndMidi(
  soirStart: string,
  soirEnd: string,
  nextMidiStart: string,
): number {
  const startMin = parseTimeToMinutes(soirStart);
  const endMin = parseTimeToMinutes(soirEnd);
  const normalizedEnd = endMin <= startMin ? endMin + 1440 : endMin;
  const nextStart = parseTimeToMinutes(nextMidiStart) + 1440;
  return nextStart - normalizedEnd;
}

/**
 * Ranks available and blocked employees for an empty slot using configured settings.
 * Never hardcodes legal thresholds: reads minDailyRestHours, maxDailyAmplitudeHours,
 * enableMealBreak, and defaultBreakMinutes directly from `settings`.
 */
export function rankCandidatesForSlot({
  employees,
  allShifts,
  absences,
  settings,
  dateIso,
  dayOfWeek,
  service,
  roleId,
  startTime,
  endTime,
}: RankCandidatesParams): RankedCandidate[] {
  const weekDateSet = getWeekDateSet(dateIso);
  const targetDate = parseISODate(dateIso);
  const prevDateIso = formatDateISO(addDays(targetDate, -1));
  const nextDateIso = formatDateISO(addDays(targetDate, 1));
  const slotDur = getEffectiveHours(startTime, endTime, undefined, settings);
  const minRestMinutes = settings.minDailyRestHours * 60;

  const candidates: RankedCandidate[] = [];

  for (const emp of employees) {
    const alreadyBooked = allShifts.some(
      (s) =>
        s.employeeId === emp.id && s.date === dateIso && s.service === service,
    );
    if (alreadyBooked) continue;

    const sk = emp.skills.find((s) => s.roleId === roleId);
    const hasSkill = Boolean(sk);
    const priority = sk ? sk.priority : 99;
    const reasons: string[] = [];

    const block = getEmployeeSlotBlockReason(
      absences,
      emp.id,
      dateIso,
      dayOfWeek,
      emp.fixedRestDays,
    );
    if (block) {
      reasons.push(block.label);
    }

    let weeklyHours = 0;
    let dailyHours = 0;
    const dayWorkedShifts: Array<{ startTime: string; endTime: string }> = [
      { startTime, endTime },
    ];
    let prevSoir: Shift | undefined;
    let nextMidi: Shift | undefined;

    for (const s of allShifts) {
      if (s.employeeId !== emp.id || s.status !== "WORKED") continue;
      if (weekDateSet.has(s.date)) {
        weeklyHours += getEffectiveHours(
          s.startTime,
          s.endTime,
          s.breakMinutes,
          settings,
        );
      }
      if (s.date === dateIso) {
        dailyHours += getEffectiveHours(
          s.startTime,
          s.endTime,
          s.breakMinutes,
          settings,
        );
        dayWorkedShifts.push(s);
      }
      if (s.date === prevDateIso && s.service === "SOIR") {
        prevSoir = s;
      }
      if (s.date === nextDateIso && s.service === "MIDI") {
        nextMidi = s;
      }
    }

    weeklyHours = Math.round(weeklyHours * 100) / 100;
    dailyHours = Math.round(dailyHours * 100) / 100;

    if (dailyHours + slotDur > emp.maxHoursPerDay) {
      reasons.push(`Plafond jour (${emp.maxHoursPerDay}h)`);
    }
    if (weeklyHours + slotDur > emp.maxHoursPerWeek) {
      reasons.push(`Plafond sem. (${emp.maxHoursPerWeek}h)`);
    }

    if (settings.enableDailyRestRule) {
      if (
        service === "MIDI" &&
        prevSoir &&
        getRestMinutesBetweenSoirAndMidi(
          prevSoir.startTime,
          prevSoir.endTime,
          startTime,
        ) < minRestMinutes
      ) {
        reasons.push(`Repos < ${settings.minDailyRestHours}h`);
      }
      if (
        service === "SOIR" &&
        nextMidi &&
        getRestMinutesBetweenSoirAndMidi(
          startTime,
          endTime,
          nextMidi.startTime,
        ) < minRestMinutes
      ) {
        reasons.push(`Repos < ${settings.minDailyRestHours}h`);
      }
    }

    if (settings.enableDailyAmplitudeRule) {
      const amplitude = calculateDailyAmplitudeHours(dayWorkedShifts);
      if (amplitude > settings.maxDailyAmplitudeHours) {
        reasons.push(`Amplitude > ${settings.maxDailyAmplitudeHours}h`);
      }
    }

    const contractTarget =
      emp.status === "CONTRACT" && emp.weeklyContractHours
        ? emp.weeklyContractHours
        : 0;
    const contractDeficit =
      contractTarget > 0
        ? Math.max(0, Math.round((contractTarget - weeklyHours) * 100) / 100)
        : 0;
    const isOverContract = contractTarget > 0 && weeklyHours >= contractTarget;

    candidates.push({
      employee: emp,
      hasSkill,
      priority,
      blocked: reasons.length > 0,
      reasons,
      weeklyHours,
      contractDeficit,
      isOverContract,
    });
  }

  return candidates.sort((a, b) => {
    // 1. Available candidates before blocked ones
    if (a.blocked !== b.blocked) return a.blocked ? 1 : -1;
    // 2. Matching role skill before fallback employees
    if (a.hasSkill !== b.hasSkill) return a.hasSkill ? -1 : 1;
    // 3. CONTRACT employees needing to catch up on hours first (largest deficit)
    const aNeedsHours =
      a.employee.status === "CONTRACT" && a.contractDeficit > 0;
    const bNeedsHours =
      b.employee.status === "CONTRACT" && b.contractDeficit > 0;
    if (aNeedsHours !== bNeedsHours) return aNeedsHours ? -1 : 1;
    if (aNeedsHours && bNeedsHours && a.contractDeficit !== b.contractDeficit) {
      return b.contractDeficit - a.contractDeficit;
    }
    // 4. Higher skill priority (#1 before #2)
    if (a.priority !== b.priority) return a.priority - b.priority;
    // 5. CONTRACT before EXTRA
    if (a.employee.status !== b.employee.status) {
      return a.employee.status === "CONTRACT" ? -1 : 1;
    }
    // 6. Equity: fewer weekly hours first
    if (a.weeklyHours !== b.weeklyHours) {
      return a.weeklyHours - b.weeklyHours;
    }
    return a.employee.firstName.localeCompare(b.employee.firstName);
  });
}
