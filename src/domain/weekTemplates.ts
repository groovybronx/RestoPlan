import {
  DEFAULT_TEMPLATE_COLOR,
  TEMPLATE_COLOR_PALETTE,
} from "../utils/colors";
import {
  dayServiceKey as templateSlotKey,
  employeeSlotKey,
  roleSlotKey,
} from "../utils/keys";
import type {
  Database,
  DateInfo,
  ExpectedShiftSlot,
  HalfDayConfig,
  Role,
  ScheduleAnalytics,
  ServiceType,
  Settings,
  Shift,
  WeekTemplate,
  WeekTemplateShift,
} from "../types";
import {
  addDays,
  calculateNetShiftHours,
  formatDateISO,
  generateId,
  getDayOfWeekIndex,
  getISOWeekKey,
  getISOWeekNumber,
  getMondayOfWeek,
  MONTH_LABELS_FR,
  parseISODate,
} from "../utils/time";
import { ABSENCE_TYPE_META, getEmployeeAbsenceForDate } from "./absences";
import {
  computeAnalytics,
  type ExpectedSlotsGetter,
  type HalfDayConfigGetter,
} from "./analytics";

export { DEFAULT_TEMPLATE_COLOR, TEMPLATE_COLOR_PALETTE, templateSlotKey };

export function isTemplateSlotOpen(
  template: WeekTemplate,
  settings: Settings,
  dayOfWeek: number,
  service: ServiceType,
): boolean {
  const key = templateSlotKey(dayOfWeek, service);
  if (template.openSlots && typeof template.openSlots[key] === "boolean") {
    return template.openSlots[key];
  }
  const baseCfg = settings.scheduleConfig.find(
    (c) => c.dayOfWeek === dayOfWeek && c.service === service,
  );
  return baseCfg ? baseCfg.isOpen : true;
}

export function buildAllOpenSlots(): Record<string, boolean> {
  const openSlots: Record<string, boolean> = {};
  for (let day = 0; day < 7; day++) {
    for (const service of ["MIDI", "SOIR"] as const) {
      openSlots[templateSlotKey(day, service)] = true;
    }
  }
  return openSlots;
}

export function buildOpenSlotsFromSettings(
  settings: Settings,
): Record<string, boolean> {
  const openSlots: Record<string, boolean> = {};
  for (let day = 0; day < 7; day++) {
    for (const service of ["MIDI", "SOIR"] as const) {
      const cfg = settings.scheduleConfig.find(
        (c) => c.dayOfWeek === day && c.service === service,
      );
      openSlots[templateSlotKey(day, service)] = cfg ? cfg.isOpen : true;
    }
  }
  return openSlots;
}

/**
 * Generates a default WeekTemplate ("Semaine standard") from legacy
 * `settings.scheduleConfig` open slots and `requiredHeadcount`.
 */
export function buildDefaultWeekTemplateFromSettings(
  settings: Settings,
  roles: Role[],
): WeekTemplate {
  const roleMap = new Map(roles.map((r) => [r.id, r]));
  const openSlots = buildOpenSlotsFromSettings(settings);
  const shifts: WeekTemplateShift[] = [];

  for (const cfg of settings.scheduleConfig) {
    if (!cfg.isOpen) continue;
    for (const [roleId, rawCount] of Object.entries(cfg.requiredHeadcount)) {
      const count = Math.max(0, Math.round(rawCount));
      const role = roleMap.get(roleId);
      if (!role || count === 0) continue;
      for (let i = 0; i < count; i++) {
        shifts.push({
          id: generateId("wtsh"),
          dayOfWeek: cfg.dayOfWeek,
          service: cfg.service,
          roleId: role.id,
          department: role.department,
          startTime: cfg.startTime,
          endTime: cfg.endTime,
          status: "WORKED",
        });
      }
    }
  }

  return {
    id: "wtpl_default",
    name: "Semaine standard",
    description:
      "Modèle de référence utilisé par défaut pour toutes les semaines.",
    color: DEFAULT_TEMPLATE_COLOR,
    isDefault: true,
    openSlots,
    createdAt: new Date().toISOString(),
    shifts,
  };
}

/**
 * Resolves the effective WeekTemplate for a given `weekKey`:
 * 1. If the week is published and has a frozen snapshot in `publishedWeekTemplates`, return it.
 * 2. If `weekTemplateAssignments[weekKey]` points to an existing template, return it.
 * 3. Otherwise return the default template (`isDefault: true`), or synthesize one from `settings.scheduleConfig`.
 */
export function resolveTemplateForWeek(
  db: Database,
  weekKey: string,
): WeekTemplate {
  const isPublished = (db.publishedWeeks ?? []).includes(weekKey);
  if (isPublished && db.publishedWeekTemplates?.[weekKey]) {
    return db.publishedWeekTemplates[weekKey];
  }

  const templates = db.weekTemplates ?? [];
  const assignedId = db.weekTemplateAssignments?.[weekKey];
  if (assignedId) {
    const assigned = templates.find((t) => t.id === assignedId);
    if (assigned) return assigned;
  }

  const defaultTpl = templates.find((t) => t.isDefault);
  if (defaultTpl) return defaultTpl;

  return buildDefaultWeekTemplateFromSettings(db.settings, db.roles);
}

/**
 * Derives a `HalfDayConfigGetter` from a WeekTemplate:
 * - `isOpen` comes from `template.openSlots` (falling back to `settings.scheduleConfig`)
 * - `requiredHeadcount[roleId]` is the count of WORKED template shifts for that role on `(dayOfWeek, service)`
 */
export function buildHalfDayConfigGetterForTemplate(
  template: WeekTemplate,
  settings: Settings,
): HalfDayConfigGetter {
  const headcountBySlot = new Map<string, Record<string, number>>();
  for (const shift of template.shifts) {
    if (shift.status !== "WORKED") continue;
    const key = templateSlotKey(shift.dayOfWeek, shift.service);
    const counts = headcountBySlot.get(key) ?? {};
    counts[shift.roleId] = (counts[shift.roleId] ?? 0) + 1;
    headcountBySlot.set(key, counts);
  }

  return (dayOfWeek: number, service: ServiceType): HalfDayConfig => {
    const baseCfg = settings.scheduleConfig.find(
      (c) => c.dayOfWeek === dayOfWeek && c.service === service,
    );
    const isOpen = isTemplateSlotOpen(template, settings, dayOfWeek, service);
    const key = templateSlotKey(dayOfWeek, service);

    return {
      dayOfWeek,
      service,
      isOpen,
      startTime:
        baseCfg?.startTime ??
        (service === "MIDI"
          ? settings.defaultMidiStart
          : settings.defaultSoirStart),
      endTime:
        baseCfg?.endTime ??
        (service === "MIDI"
          ? settings.defaultMidiEnd
          : settings.defaultSoirEnd),
      requiredHeadcount: isOpen ? (headcountBySlot.get(key) ?? {}) : {},
    };
  };
}

/**
 * Builds an `ExpectedSlotsGetter` returning the exact `(startTime, endTime, breakMinutes)`
 * defined by a WeekTemplate for each `(dayOfWeek, service, roleId)`.
 */
export function buildExpectedSlotsGetterForTemplate(
  template: WeekTemplate,
): ExpectedSlotsGetter {
  const bySlotRole = new Map<string, ExpectedShiftSlot[]>();
  for (const shift of template.shifts) {
    if (shift.status !== "WORKED") continue;
    const key = roleSlotKey(shift.dayOfWeek, shift.service, shift.roleId);
    const list = bySlotRole.get(key) ?? [];
    const slot: ExpectedShiftSlot = {
      startTime: shift.startTime,
      endTime: shift.endTime,
    };
    if (shift.breakMinutes !== undefined) {
      slot.breakMinutes = shift.breakMinutes;
    }
    list.push(slot);
    bySlotRole.set(key, list);
  }

  return (
    _dateIso: string,
    dayOfWeek: number,
    service: ServiceType,
    roleId: string,
  ): ExpectedShiftSlot[] =>
    bySlotRole.get(roleSlotKey(dayOfWeek, service, roleId)) ?? [];
}

/**
 * Captures all WORKED shifts of a week as a reusable WeekTemplate indexed by
 * day of week (0 = Monday .. 6 = Sunday).
 */
export function createWeekTemplateFromShifts(params: {
  name: string;
  description?: string;
  color?: string;
  weekShifts: Shift[];
  settings?: Settings;
  includeEmployees?: boolean;
}): WeekTemplate {
  const trimmedName = params.name.trim();
  const trimmedDescription = params.description?.trim();
  const includeEmployees = params.includeEmployees ?? true;

  const templateShifts: WeekTemplateShift[] = params.weekShifts
    .filter((shift) => shift.status === "WORKED")
    .map((shift) => {
      const dayOfWeek = getDayOfWeekIndex(parseISODate(shift.date));
      const base: WeekTemplateShift = {
        id: generateId("wtsh"),
        dayOfWeek,
        service: shift.service,
        roleId: shift.roleId,
        department: shift.department,
        startTime: shift.startTime,
        endTime: shift.endTime,
        status: shift.status,
      };
      if (includeEmployees && shift.employeeId) {
        base.employeeId = shift.employeeId;
      }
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
    color: params.color ?? DEFAULT_TEMPLATE_COLOR,
    openSlots: params.settings
      ? buildOpenSlotsFromSettings(params.settings)
      : undefined,
    createdAt: new Date().toISOString(),
    shifts: templateShifts,
  };
  if (trimmedDescription) {
    template.description = trimmedDescription;
  }
  return template;
}

interface TemplateWorkSummary {
  totalHours: number;
  totalSlots: number;
  hoursByRole: Record<string, number>;
}

function summarizeTemplateWork(
  template: WeekTemplate,
  breakSettings: Pick<Settings, "enableMealBreak" | "defaultBreakMinutes">,
  activeServices?: ServiceType[],
  settings?: Settings,
): TemplateWorkSummary {
  let totalHours = 0;
  let totalSlots = 0;
  const hoursByRole: Record<string, number> = {};

  for (const shift of template.shifts) {
    if (shift.status !== "WORKED") continue;
    if (activeServices && !activeServices.includes(shift.service)) continue;
    if (
      settings &&
      !isTemplateSlotOpen(template, settings, shift.dayOfWeek, shift.service)
    ) {
      continue;
    }
    const h = calculateNetShiftHours(shift, breakSettings);
    totalHours += h;
    totalSlots += 1;
    hoursByRole[shift.roleId] =
      Math.round(((hoursByRole[shift.roleId] ?? 0) + h) * 10) / 10;
  }

  return {
    totalHours: Math.round(totalHours * 10) / 10,
    totalSlots,
    hoursByRole,
  };
}

/**
 * Computes total effective worked hours contained in a WeekTemplate.
 */
export function getWeekTemplateTotalHours(
  template: WeekTemplate,
  enableMealBreak: boolean,
  defaultBreakMinutes: number,
  activeServices?: ServiceType[],
  settings?: Settings,
): number {
  return summarizeTemplateWork(
    template,
    { enableMealBreak, defaultBreakMinutes },
    activeServices,
    settings,
  ).totalHours;
}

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
  /** Pre-assigned shifts that will actually be written to the target week. */
  plannedShifts: Shift[];
  /** Number of anonymous (unassigned) shifts in the template that become vacant positions. */
  anonymousShiftCount: number;
  /** Number of existing shifts on the target week that will be replaced. */
  replacedShiftCount: number;
  /** Shifts skipped because the pre-assigned employee has an absence on the target date. */
  skippedAbsences: SkippedAbsenceEntry[];
  /** Shifts skipped because the pre-assigned employee was deleted or deactivated. */
  skippedInactiveEmployees: SkippedEmployeeEntry[];
  /** Shifts skipped because the target service is closed. */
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
 * Simulates applying a hybrid WeekTemplate onto `weekDates` (replacing the week).
 * - Pre-assigned shifts (`employeeId` defined) are converted into real shifts (skipping absences/inactive).
 * - Anonymous shifts (`!employeeId`) remain unassigned and surface as vacant positions (`understaffedSlots`).
 */
export function previewWeekTemplateApplication(params: {
  template: WeekTemplate;
  db: Database;
  activeMonday: Date;
  weekDates: DateInfo[];
  activeServices: ServiceType[];
  getHalfDayConfig?: HalfDayConfigGetter;
}): WeekTemplatePreview {
  const { template, db, activeMonday, weekDates, activeServices } = params;
  const effectiveGetHalfDayConfig =
    params.getHalfDayConfig ??
    buildHalfDayConfigGetterForTemplate(template, db.settings);
  const expectedSlotsGetter = buildExpectedSlotsGetterForTemplate(template);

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
  let anonymousShiftCount = 0;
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

    const slotConfig = effectiveGetHalfDayConfig(
      tplShift.dayOfWeek,
      tplShift.service,
    );
    if (!slotConfig.isOpen) {
      skippedClosedSlots += 1;
      continue;
    }

    const role = roleById.get(tplShift.roleId);
    if (!role) {
      skippedMissingRoles += 1;
      continue;
    }

    if (!tplShift.employeeId) {
      anonymousShiftCount += 1;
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

    const dedupeKey = employeeSlotKey(
      employee.id,
      targetDate.iso,
      tplShift.service,
    );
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

  // Match applyWeekTemplateToWeek: preserve locked shifts on the target week
  const lockedOnWeek = db.shifts.filter(
    (s) => weekDateSet.has(s.date) && s.isLocked === true,
  );
  const lockedSlotKeys = new Set(
    lockedOnWeek.map((s) => employeeSlotKey(s.employeeId, s.date, s.service)),
  );
  const nonCollidingPlanned = plannedShifts.filter(
    (s) =>
      !lockedSlotKeys.has(employeeSlotKey(s.employeeId, s.date, s.service)),
  );
  const effectiveWeekShifts = [...lockedOnWeek, ...nonCollidingPlanned];

  const simulatedShifts = [
    ...db.shifts.filter((s) => !weekDateSet.has(s.date)),
    ...effectiveWeekShifts,
  ];

  const analytics = computeAnalytics({
    db: { ...db, shifts: simulatedShifts },
    periodMode: "WEEK",
    periodDates: weekDates,
    periodShifts: effectiveWeekShifts,
    weekDates,
    weekShifts: effectiveWeekShifts,
    activeServices,
    getHalfDayConfig: effectiveGetHalfDayConfig,
    getExpectedSlots: expectedSlotsGetter,
  });

  const totalMissingPositions = analytics.understaffedSlots.reduce(
    (sum, slot) => sum + slot.missing,
    0,
  );

  return {
    plannedShifts,
    anonymousShiftCount,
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
 * Replaces the target week's shifts with the pre-assigned shifts produced by
 * applying the given WeekTemplate.
 */
export function applyWeekTemplateToWeek(params: {
  template: WeekTemplate;
  db: Database;
  activeMonday: Date;
  weekDates: DateInfo[];
  activeServices: ServiceType[];
  getHalfDayConfig?: HalfDayConfigGetter;
}): ApplyWeekTemplateResult {
  const preview = previewWeekTemplateApplication(params);
  const weekDateSet = new Set(params.weekDates.map((d) => d.iso));

  // Preserve locked shifts on the target week and avoid collisions
  const lockedOnWeek = params.db.shifts.filter(
    (s) => weekDateSet.has(s.date) && s.isLocked === true,
  );
  const lockedSlotKeys = new Set(
    lockedOnWeek.map((s) => employeeSlotKey(s.employeeId, s.date, s.service)),
  );
  const nonCollidingPlanned = preview.plannedShifts.filter(
    (s) =>
      !lockedSlotKeys.has(employeeSlotKey(s.employeeId, s.date, s.service)),
  );

  const shifts: Shift[] = [
    ...params.db.shifts.filter((s) => !weekDateSet.has(s.date)),
    ...lockedOnWeek,
    ...nonCollidingPlanned,
  ];

  return { shifts, preview };
}

export interface AnnualWeekForecast {
  weekKey: string;
  mondayIso: string;
  sundayIso: string;
  weekNumber: number;
  monthIndex: number; // 0..11 (month of Thursday / majority of days)
  template: WeekTemplate;
  isExplicitAssignment: boolean;
  isPublished: boolean;
  neededHours: number;
  contractCapacityHours: number;
  /** Positive = hours needing extras/seasonal hires; negative = spare contract capacity. */
  deltaHours: number;
  neededSlotsCount: number;
  hoursByRole: Record<string, number>;
}

export interface AnnualMonthForecast {
  monthIndex: number; // 0..11
  label: string;
  weeks: AnnualWeekForecast[];
  totalNeededHours: number;
  totalContractCapacityHours: number;
  totalDeltaHours: number;
}

export interface AnnualForecast {
  year: number;
  contractCapacityPerWeek: number;
  weeks: AnnualWeekForecast[];
  months: AnnualMonthForecast[];
  totalNeededHours: number;
  totalContractCapacityHours: number;
  totalExtraHoursNeeded: number;
}

/**
 * Computes weekly and monthly staffing forecasts for an entire calendar year
 * based on assigned/default WeekTemplates vs active contract team capacity.
 */
export function computeAnnualForecast(
  db: Database,
  year: number,
  activeServices: ServiceType[],
): AnnualForecast {
  const contractCapacityPerWeek =
    Math.round(
      db.employees
        .filter((e) => e.active && e.status === "CONTRACT")
        .reduce((sum, e) => sum + (e.weeklyContractHours ?? 0), 0) * 10,
    ) / 10;

  const publishedSet = new Set(db.publishedWeeks ?? []);

  // Iterate all ISO weeks whose Thursday falls in `year`
  const jan4 = new Date(year, 0, 4);
  let cursorMonday = getMondayOfWeek(jan4);
  const weeks: AnnualWeekForecast[] = [];

  while (true) {
    const thursday = addDays(cursorMonday, 3);
    if (thursday.getFullYear() > year) break;
    if (thursday.getFullYear() === year) {
      const weekKey = getISOWeekKey(cursorMonday);
      const sunday = addDays(cursorMonday, 6);
      const template = resolveTemplateForWeek(db, weekKey);
      const isExplicitAssignment = Boolean(
        db.weekTemplateAssignments?.[weekKey],
      );
      const isPublished = publishedSet.has(weekKey);

      const {
        totalHours: neededHours,
        totalSlots: neededSlotsCount,
        hoursByRole,
      } = summarizeTemplateWork(
        template,
        db.settings,
        activeServices,
        db.settings,
      );
      const deltaHours =
        Math.round((neededHours - contractCapacityPerWeek) * 10) / 10;

      weeks.push({
        weekKey,
        mondayIso: formatDateISO(cursorMonday),
        sundayIso: formatDateISO(sunday),
        weekNumber: getISOWeekNumber(cursorMonday),
        monthIndex: thursday.getMonth(),
        template,
        isExplicitAssignment,
        isPublished,
        neededHours,
        contractCapacityHours: contractCapacityPerWeek,
        deltaHours,
        neededSlotsCount,
        hoursByRole,
      });
    }
    cursorMonday = addDays(cursorMonday, 7);
  }

  const months: AnnualMonthForecast[] = MONTH_LABELS_FR.map(
    (label, monthIndex) => {
      const monthWeeks = weeks.filter((w) => w.monthIndex === monthIndex);
      const totalNeededHours =
        Math.round(monthWeeks.reduce((s, w) => s + w.neededHours, 0) * 10) / 10;
      const totalContractCapacityHours =
        Math.round(
          monthWeeks.reduce((s, w) => s + w.contractCapacityHours, 0) * 10,
        ) / 10;
      const totalDeltaHours =
        Math.round((totalNeededHours - totalContractCapacityHours) * 10) / 10;
      return {
        monthIndex,
        label,
        weeks: monthWeeks,
        totalNeededHours,
        totalContractCapacityHours,
        totalDeltaHours,
      };
    },
  );

  const totalNeededHours =
    Math.round(weeks.reduce((s, w) => s + w.neededHours, 0) * 10) / 10;
  const totalContractCapacityHours =
    Math.round(weeks.reduce((s, w) => s + w.contractCapacityHours, 0) * 10) /
    10;
  const totalExtraHoursNeeded =
    Math.round(weeks.reduce((s, w) => s + Math.max(0, w.deltaHours), 0) * 10) /
    10;

  return {
    year,
    contractCapacityPerWeek,
    weeks,
    months,
    totalNeededHours,
    totalContractCapacityHours,
    totalExtraHoursNeeded,
  };
}
