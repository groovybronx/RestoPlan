import { describe, expect, it } from "vitest";
import { createEmptyDatabase, DEFAULT_ROLES } from "../../data/defaults";
import type {
  Database,
  Employee,
  HalfDayConfig,
  ServiceType,
  Shift,
  WeekTemplate,
} from "../../types";
import { getWeekDates, parseISODate } from "../../utils/time";
import { autoPlanWeek } from "../scheduler";
import {
  applyWeekTemplateToWeek,
  buildAllOpenSlots,
  buildDefaultWeekTemplateFromSettings,
  buildExpectedSlotsGetterForTemplate,
  buildHalfDayConfigGetterForTemplate,
  computeAnnualForecast,
  createWeekTemplateFromShifts,
  getWeekTemplateTotalHours,
  previewWeekTemplateApplication,
  resolveTemplateForWeek,
  templateSlotKey,
} from "../weekTemplates";

const ACTIVE_SERVICES: ServiceType[] = ["MIDI", "SOIR"];

function makeEmployee(overrides: Partial<Employee> & { id: string }): Employee {
  return {
    firstName: "Alice",
    lastName: "Martin",
    status: "CONTRACT",
    weeklyContractHours: 35,
    maxHoursPerDay: 10,
    maxHoursPerWeek: 44,
    skills: [{ roleId: DEFAULT_ROLES[0].id, priority: 1 }],
    active: true,
    ...overrides,
  };
}

function makeShift(overrides: Partial<Shift> & { id: string }): Shift {
  return {
    weekKey: "2026-01-05",
    date: "2026-01-05",
    service: "MIDI",
    employeeId: "emp_1",
    roleId: DEFAULT_ROLES[0].id,
    department: DEFAULT_ROLES[0].department,
    startTime: "11:00",
    endTime: "15:00",
    status: "WORKED",
    ...overrides,
  };
}

function makeConfigGetter(db: Database) {
  return (dayOfWeek: number, service: ServiceType): HalfDayConfig => {
    const found = db.settings.scheduleConfig.find(
      (c) => c.dayOfWeek === dayOfWeek && c.service === service,
    );
    if (found) return found;
    return {
      dayOfWeek,
      service,
      isOpen: false,
      startTime: "11:00",
      endTime: "15:00",
      requiredHeadcount: {},
    };
  };
}

describe("weekTemplates domain", () => {
  it("captures only WORKED shifts indexed by dayOfWeek and computes total hours", () => {
    const weekShifts: Shift[] = [
      makeShift({
        id: "s1",
        date: "2026-01-05", // Monday (0)
        service: "MIDI",
        startTime: "11:00",
        endTime: "15:00",
        status: "WORKED",
      }),
      makeShift({
        id: "s2",
        date: "2026-01-06", // Tuesday (1)
        service: "SOIR",
        startTime: "18:00",
        endTime: "23:00",
        status: "WORKED",
      }),
      makeShift({
        id: "s3",
        date: "2026-01-07", // Wednesday (2)
        service: "MIDI",
        status: "CP",
      }),
    ];

    const tpl = createWeekTemplateFromShifts({
      name: "  Rotation A  ",
      description: "  Haute saison  ",
      weekShifts,
    });

    expect(tpl.name).toBe("Rotation A");
    expect(tpl.description).toBe("Haute saison");
    expect(tpl.shifts).toHaveLength(2);
    expect(tpl.shifts[0].dayOfWeek).toBe(0);
    expect(tpl.shifts[1].dayOfWeek).toBe(1);
    expect(getWeekTemplateTotalHours(tpl, false, 0)).toBe(9);
  });

  it("replaces target week shifts while preserving other weeks, and leaves vacant slots when an employee is absent or inactive", () => {
    const roleId = DEFAULT_ROLES[0].id;
    const emp1 = makeEmployee({
      id: "emp_1",
      firstName: "Marie",
      lastName: "D.",
    });
    const emp2 = makeEmployee({
      id: "emp_2",
      firstName: "Lucas",
      lastName: "B.",
      active: false,
    });

    const db = createEmptyDatabase(undefined, DEFAULT_ROLES, [emp1, emp2]);
    // Require 2 people on Monday MIDI (dayOfWeek 0) and 1 on Tuesday MIDI (dayOfWeek 1)
    db.settings.scheduleConfig = db.settings.scheduleConfig.map((cfg) => {
      if (cfg.dayOfWeek === 0 && cfg.service === "MIDI") {
        return { ...cfg, isOpen: true, requiredHeadcount: { [roleId]: 2 } };
      }
      if (cfg.dayOfWeek === 1 && cfg.service === "MIDI") {
        return { ...cfg, isOpen: true, requiredHeadcount: { [roleId]: 1 } };
      }
      return { ...cfg, isOpen: false, requiredHeadcount: {} };
    });

    // Existing shifts: one in target week (to be replaced), one in another week (to be preserved)
    db.shifts = [
      makeShift({ id: "old_target", date: "2026-01-12", employeeId: "emp_1" }),
      makeShift({
        id: "other_week",
        weekKey: "2026-01-19",
        date: "2026-01-19",
        employeeId: "emp_1",
      }),
    ];

    // emp_1 is on CONGE_PAYE on Tuesday 2026-01-13
    db.absences = [
      {
        id: "abs_1",
        employeeId: "emp_1",
        type: "CONGE_PAYE",
        startDate: "2026-01-13",
        endDate: "2026-01-13",
      },
    ];

    const template = createWeekTemplateFromShifts({
      name: "Semaine standard",
      weekShifts: [
        makeShift({
          id: "t1",
          date: "2026-01-05", // Monday
          service: "MIDI",
          employeeId: "emp_1",
          roleId,
        }),
        makeShift({
          id: "t2",
          date: "2026-01-05", // Monday (inactive employee)
          service: "MIDI",
          employeeId: "emp_2",
          roleId,
        }),
        makeShift({
          id: "t3",
          date: "2026-01-06", // Tuesday (emp_1 will be absent on target week)
          service: "MIDI",
          employeeId: "emp_1",
          roleId,
        }),
      ],
    });

    const targetMonday = parseISODate("2026-01-12");
    const targetWeekDates = getWeekDates(targetMonday);
    const getConfig = makeConfigGetter(db);

    const preview = previewWeekTemplateApplication({
      template,
      db,
      activeMonday: targetMonday,
      weekDates: targetWeekDates,
      activeServices: ACTIVE_SERVICES,
      getHalfDayConfig: getConfig,
    });

    expect(preview.replacedShiftCount).toBe(1);
    expect(preview.plannedShifts).toHaveLength(1);
    expect(preview.plannedShifts[0].date).toBe("2026-01-12");
    expect(preview.skippedAbsences).toHaveLength(1);
    expect(preview.skippedAbsences[0].absenceShort).toBe("CP");
    expect(preview.skippedInactiveEmployees).toHaveLength(1);
    expect(preview.skippedInactiveEmployees[0].reason).toBe("inactive");
    // Monday needs 2 (1 filled -> 1 missing) + Tuesday needs 1 (0 filled due to absence -> 1 missing)
    expect(preview.totalMissingPositions).toBe(2);
    expect(preview.analytics.understaffedSlots).toHaveLength(2);

    const applied = applyWeekTemplateToWeek({
      template,
      db,
      activeMonday: targetMonday,
      weekDates: targetWeekDates,
      activeServices: ACTIVE_SERVICES,
      getHalfDayConfig: getConfig,
    });

    // Old target week shift is replaced; other week shift is preserved
    expect(applied.shifts.some((s) => s.id === "old_target")).toBe(false);
    expect(applied.shifts.some((s) => s.id === "other_week")).toBe(true);
    expect(applied.shifts).toHaveLength(2);
  });

  it("migrates settings.scheduleConfig into a default WeekTemplate and resolves published > assigned > default", () => {
    const db = createEmptyDatabase();
    const roleId = DEFAULT_ROLES[0].id;
    db.settings.scheduleConfig = db.settings.scheduleConfig.map((cfg) =>
      cfg.dayOfWeek === 0 && cfg.service === "MIDI"
        ? { ...cfg, isOpen: true, requiredHeadcount: { [roleId]: 2 } }
        : { ...cfg, isOpen: false, requiredHeadcount: {} },
    );

    const defaultTpl = buildDefaultWeekTemplateFromSettings(
      db.settings,
      db.roles,
    );
    expect(defaultTpl.isDefault).toBe(true);
    expect(defaultTpl.shifts).toHaveLength(2);
    expect(defaultTpl.shifts.every((s) => s.employeeId === undefined)).toBe(
      true,
    );

    const summerTpl: WeekTemplate = {
      id: "wtpl_summer",
      name: "Haute saison",
      color: "#f59e0b",
      createdAt: "2026-01-01T00:00:00.000Z",
      openSlots: { [templateSlotKey(0, "MIDI")]: true },
      shifts: [
        {
          id: "s_sum_1",
          dayOfWeek: 0,
          service: "MIDI",
          roleId,
          department: DEFAULT_ROLES[0].department,
          startTime: "12:00",
          endTime: "14:30",
          status: "WORKED",
        },
      ],
    };

    const frozenPublished: WeekTemplate = {
      ...summerTpl,
      id: "wtpl_frozen",
      name: "Figé publié",
    };

    db.weekTemplates = [defaultTpl, summerTpl];
    db.weekTemplateAssignments = { "2026-07-06": summerTpl.id };
    db.publishedWeeks = ["2026-07-06"];
    db.publishedWeekTemplates = { "2026-07-06": frozenPublished };

    // Published week returns frozen snapshot
    expect(resolveTemplateForWeek(db, "2026-07-06").name).toBe("Figé publié");
    // Unassigned week returns default template
    expect(resolveTemplateForWeek(db, "2026-02-02").id).toBe(defaultTpl.id);
    // Non-published assigned week returns assigned template
    db.weekTemplateAssignments["2026-07-13"] = summerTpl.id;
    expect(resolveTemplateForWeek(db, "2026-07-13").id).toBe(summerTpl.id);
  });

  it("propagates exact template shift hours to understaffedSlots and autoPlanWeek", () => {
    const role = DEFAULT_ROLES[0];
    const emp = makeEmployee({
      id: "emp_1",
      weeklyContractHours: 35,
      skills: [{ roleId: role.id, priority: 1 }],
    });
    const db = createEmptyDatabase(undefined, DEFAULT_ROLES, [emp]);
    db.settings.enableMealBreak = false;

    const customTpl: WeekTemplate = {
      id: "wtpl_rush",
      name: "Coup de feu",
      color: "#ec4899",
      isDefault: true,
      openSlots: {
        [templateSlotKey(0, "MIDI")]: true,
        [templateSlotKey(0, "SOIR")]: false,
        [templateSlotKey(1, "MIDI")]: false,
        [templateSlotKey(1, "SOIR")]: false,
        [templateSlotKey(2, "MIDI")]: false,
        [templateSlotKey(2, "SOIR")]: false,
        [templateSlotKey(3, "MIDI")]: false,
        [templateSlotKey(3, "SOIR")]: false,
        [templateSlotKey(4, "MIDI")]: false,
        [templateSlotKey(4, "SOIR")]: false,
        [templateSlotKey(5, "MIDI")]: false,
        [templateSlotKey(5, "SOIR")]: false,
        [templateSlotKey(6, "MIDI")]: false,
        [templateSlotKey(6, "SOIR")]: false,
      },
      createdAt: "2026-01-01T00:00:00.000Z",
      shifts: [
        {
          id: "rush_1",
          dayOfWeek: 0,
          service: "MIDI",
          roleId: role.id,
          department: role.department,
          startTime: "12:00",
          endTime: "14:30",
          status: "WORKED",
        },
      ],
    };
    db.weekTemplates = [customTpl];

    const monday = parseISODate("2026-01-12");
    const weekDates = getWeekDates(monday);

    const preview = previewWeekTemplateApplication({
      template: customTpl,
      db,
      activeMonday: monday,
      weekDates,
      activeServices: ACTIVE_SERVICES,
    });

    expect(preview.anonymousShiftCount).toBe(1);
    expect(preview.analytics.understaffedSlots).toHaveLength(1);
    expect(preview.analytics.understaffedSlots[0].expectedShifts).toEqual([
      { startTime: "12:00", endTime: "14:30" },
    ]);

    const autoPlanned = autoPlanWeek(
      db,
      monday,
      weekDates,
      ACTIVE_SERVICES,
      buildHalfDayConfigGetterForTemplate(customTpl, db.settings),
      buildExpectedSlotsGetterForTemplate(customTpl),
    );
    expect(autoPlanned).toHaveLength(1);
    expect(autoPlanned[0].startTime).toBe("12:00");
    expect(autoPlanned[0].endTime).toBe("14:30");
  });

  it("computes annual forecast comparing template needs against contract team capacity", () => {
    const role = DEFAULT_ROLES[0];
    const emp = makeEmployee({
      id: "emp_1",
      weeklyContractHours: 10,
      skills: [{ roleId: role.id, priority: 1 }],
    });
    const db = createEmptyDatabase(undefined, DEFAULT_ROLES, [emp]);
    db.settings.enableMealBreak = false;

    const baseTpl: WeekTemplate = {
      id: "wtpl_base",
      name: "Standard",
      color: "#6366f1",
      isDefault: true,
      openSlots: { [templateSlotKey(0, "MIDI")]: true },
      createdAt: "2026-01-01T00:00:00.000Z",
      shifts: [
        {
          id: "b1",
          dayOfWeek: 0,
          service: "MIDI",
          roleId: role.id,
          department: role.department,
          startTime: "10:00",
          endTime: "15:00", // 5h (< 10h contract capacity)
          status: "WORKED",
        },
      ],
    };

    const peakTpl: WeekTemplate = {
      id: "wtpl_peak",
      name: "Pic",
      color: "#f59e0b",
      openSlots: { [templateSlotKey(0, "MIDI")]: true },
      createdAt: "2026-01-01T00:00:00.000Z",
      shifts: [
        {
          id: "p1",
          dayOfWeek: 0,
          service: "MIDI",
          roleId: role.id,
          department: role.department,
          startTime: "08:00",
          endTime: "22:00", // 14h (> 10h capacity -> +4h extras)
          status: "WORKED",
        },
      ],
    };

    db.weekTemplates = [baseTpl, peakTpl];
    db.weekTemplateAssignments = { "2026-07-06": peakTpl.id };

    const forecast = computeAnnualForecast(db, 2026, ACTIVE_SERVICES);
    expect(forecast.weeks.length).toBeGreaterThanOrEqual(52);
    expect(forecast.contractCapacityPerWeek).toBe(10);
    const peakWeek = forecast.weeks.find((w) => w.weekKey === "2026-07-06");
    expect(peakWeek?.neededHours).toBe(14);
    expect(peakWeek?.deltaHours).toBe(4);
    expect(forecast.totalExtraHoursNeeded).toBe(4);
  });

  it("buildAllOpenSlots opens every day/service slot explicitly", () => {
    const slots = buildAllOpenSlots();
    expect(Object.keys(slots)).toHaveLength(14);
    for (let day = 0; day < 7; day++) {
      expect(slots[templateSlotKey(day, "MIDI")]).toBe(true);
      expect(slots[templateSlotKey(day, "SOIR")]).toBe(true);
    }
  });
});
