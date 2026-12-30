import type {
  Database,
  DateInfo,
  ScheduleAnalytics,
  ServiceType,
  Shift,
  WeekTemplate,
  WeekTemplateShift,
} from "../types";
import {
  calculateEffectiveDurationHours,
  generateId,
  getDayOfWeekIndex,
  getISOWeekKey,
  parseISODate,
  resolveShiftBreakMinutes,
} from "../utils/time";
import { ABSENCE_TYPE_META, getEmployeeAbsenceForDate } from "./absences";
import { computeAnalytics, type HalfDayConfigGetter } from "./analytics";

export interface SkippedAbsenceEntry {
  shift: WeekTemplateShift;
  dateIso: string;
  employeeName: string;
  absenceShort: string;
  absenceLabel: string;
}

export interface SkippedEmployeeEntry {
  shift: WeekTemplateShift;
  employeeId: string;
  employeeName: string;
  reason: "missing" | "inactive";
}

export interface WeekTemplatePreview {
  /** Shifts that will actually be written to the target week. */
  plannedShifts: Shift[];
  /** Number of existing shifts on the target week that will be replaced. */
  replacedShiftCount: number;
  /** Shifts skipped because the employee has an absence on the target date. */
  skippedAbsences: SkippedAbsenceEntry[];
  /** Shifts skipped because the employee was deleted or deactivated. */
  skippedInactiveEmployees: SkippedEmployeeEntry[];
  /** Shifts skipped because the target service is closed in current settings. */
  skippedClosedSlots: number;
  /** Shifts skipped because their role no longer exists. */
  skippedMissingRoles: number;
  /** Full week analytics simulated with the template applied (including understaffedSlots). */
  analytics: ScheduleAnalytics;
  /** Total vacant positions remaining to fill after applying the template. */
  totalMissingPositions: number;
}

export interface ApplyWeekTemplateResult {
  shifts: Shift[];
  preview: WeekTemplatePreview;
}

/**
 * Captures all WORKED shifts of a week as a reusable WeekTemplate indexed by
 * day of week (0 = Monday .. 6 = Sunday).
 */
export function createWeekTemplateFromShifts(params: {
  name: string;
  description?: string;
  weekShifts: Shift[];
}): WeekTemplate {
  const trimmedName = params.name.trim();
  const trimmedDescription = params.description?.trim();

  const templateShifts: WeekTemplateShift[] = params.weekShifts
    .filter((shift) => shift.status === "WORKED")
    .map((shift) => {
      const dayOfWeek = getDayOfWeekIndex(parseISODate(shift.date));
      const base: WeekTemplateShift = {
        dayOfWeek,
        service: shift.service,
        employeeId: shift.employeeId,
        roleId: shift.roleId,
        department: shift.department,
        startTime: shift.startTime,
        endTime: shift.endTime,
        status: shift.status,
      };
      if (shift.breakMinutes !== undefined) {
        base.breakMinutes = shift.breakMinutes;
      }
      return base;
    })
    .sort((a, b) => {
      if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
      if (a.service !== b.service) return a.service === "MIDI" ? -1 : 1;
      return a.startTime.localeCompare(b.startTime);
    });

  const template: WeekTemplate = {
    id: generateId("wtpl"),
    name: trimmedName,
    createdAt: new Date().toISOString(),
    shifts: templateShifts,
  };
  if (trimmedDescription) {
    template.description = trimmedDescription;
  }
  return template;
}

/**
 * Computes total effective worked hours contained in a WeekTemplate.
 */
export function getWeekTemplateTotalHours(
  template: WeekTemplate,
  enableMealBreak: boolean,
  defaultBreakMinutes: number,
): number {
  let total = 0;
  for (const shift of template.shifts) {
    if (shift.status !== "WORKED") continue;
    const breakMinutes = resolveShiftBreakMinutes(
      shift.breakMinutes,
      enableMealBreak,
      defaultBreakMinutes,
    );
    total += calculateEffectiveDurationHours(
      shift.startTime,
      shift.endTime,
      breakMinutes,
    );
  }
  return Math.round(total * 10) / 10;
}

/**
 * Simulates applying a WeekTemplate onto `weekDates` (replacing the week),
 * detecting absences, inactive/missing employees, closed slots, and computing
 * the resulting vacant positions (`understaffedSlots`) via `computeAnalytics`.
 */
export function previewWeekTemplateApplication(params: {
  template: WeekTemplate;
  db: Database;
  activeMonday: Date;
  weekDates: DateInfo[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
}): WeekTemplatePreview {
  const {
    template,
    db,
    activeMonday,
    weekDates,
    activeServices,
    getHalfDayConfig,
  } = params;

  const weekKey = getISOWeekKey(activeMonday);
  const weekDateSet = new Set(weekDates.map((d) => d.iso));
  const dateByDayIndex = new Map(weekDates.map((d) => [d.dayOfWeek, d]));
  const employeeById = new Map(db.employees.map((e) => [e.id, e]));
  const roleById = new Map(db.roles.map((r) => [r.id, r]));

  const replacedShiftCount = db.shifts.filter((s) =>
    weekDateSet.has(s.date),
  ).length;

  const plannedShifts: Shift[] = [];
  const skippedAbsences: SkippedAbsenceEntry[] = [];
  const skippedInactiveEmployees: SkippedEmployeeEntry[] = [];
  let skippedClosedSlots = 0;
  let skippedMissingRoles = 0;

  const seenSlots = new Set<string>();

  for (const tplShift of template.shifts) {
    const targetDate = dateByDayIndex.get(tplShift.dayOfWeek);
    if (!targetDate) continue;

    if (!activeServices.includes(tplShift.service)) {
      skippedClosedSlots += 1;
      continue;
    }

    const slotConfig = getHalfDayConfig(tplShift.dayOfWeek, tplShift.service);
    if (!slotConfig.isOpen) {
      skippedClosedSlots += 1;
      continue;
    }

    const role = roleById.get(tplShift.roleId);
    if (!role) {
      skippedMissingRoles += 1;
      continue;
    }

    const employee = employeeById.get(tplShift.employeeId);
    if (!employee) {
      skippedInactiveEmployees.push({
        shift: tplShift,
        employeeId: tplShift.employeeId,
        employeeName: "Équipier supprimé",
        reason: "missing",
      });
      continue;
    }

    if (!employee.active) {
      skippedInactiveEmployees.push({
        shift: tplShift,
        employeeId: employee.id,
        employeeName: `${employee.firstName} ${employee.lastName}`.trim(),
        reason: "inactive",
      });
      continue;
    }

    const absence = getEmployeeAbsenceForDate(
      db.absences,
      employee.id,
      targetDate.iso,
    );
    if (absence) {
      const meta = ABSENCE_TYPE_META[absence.type];
      skippedAbsences.push({
        shift: tplShift,
        dateIso: targetDate.iso,
        employeeName: `${employee.firstName} ${employee.lastName}`.trim(),
        absenceShort: meta.short,
        absenceLabel: meta.label,
      });
      continue;
    }

    const dedupeKey = `${employee.id}|${targetDate.iso}|${tplShift.service}`;
    if (seenSlots.has(dedupeKey)) continue;
    seenSlots.add(dedupeKey);

    const newShift: Shift = {
      id: generateId("sh_tpl"),
      weekKey,
      date: targetDate.iso,
      service: tplShift.service,
      employeeId: employee.id,
      roleId: role.id,
      department: role.department,
      startTime: tplShift.startTime,
      endTime: tplShift.endTime,
      status: tplShift.status,
    };
    if (tplShift.breakMinutes !== undefined) {
      newShift.breakMinutes = tplShift.breakMinutes;
    }
    plannedShifts.push(newShift);
  }

  const simulatedShifts = [
    ...db.shifts.filter((s) => !weekDateSet.has(s.date)),
    ...plannedShifts,
  ];

  const analytics = computeAnalytics({
    db: { ...db, shifts: simulatedShifts },
    periodMode: "WEEK",
    periodDates: weekDates,
    periodShifts: plannedShifts,
    weekDates,
    weekShifts: plannedShifts,
    activeServices,
    getHalfDayConfig,
  });

  const totalMissingPositions = analytics.understaffedSlots.reduce(
    (sum, slot) => sum + slot.missing,
    0,
  );

  return {
    plannedShifts,
    replacedShiftCount,
    skippedAbsences,
    skippedInactiveEmployees,
    skippedClosedSlots,
    skippedMissingRoles,
    analytics,
    totalMissingPositions,
  };
}

/**
 * Replaces the target week's shifts with the shifts produced by applying the
 * given WeekTemplate.
 */
export function applyWeekTemplateToWeek(params: {
  template: WeekTemplate;
  db: Database;
  activeMonday: Date;
  weekDates: DateInfo[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
}): ApplyWeekTemplateResult {
  const preview = previewWeekTemplateApplication(params);
  const weekDateSet = new Set(params.weekDates.map((d) => d.iso));

  const shifts: Shift[] = [
    ...params.db.shifts.filter((s) => !weekDateSet.has(s.date)),
    ...preview.plannedShifts,
  ];

  return { shifts, preview };
}
