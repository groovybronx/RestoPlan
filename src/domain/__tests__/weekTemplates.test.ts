import { describe, expect, it } from "vitest";
import { createEmptyDatabase, DEFAULT_ROLES } from "../../data/defaults";
import type {
  Database,
  Employee,
  HalfDayConfig,
  ServiceType,
  Shift,
} from "../../types";
import { getWeekDates, parseISODate } from "../../utils/time";
import {
  applyWeekTemplateToWeek,
  createWeekTemplateFromShifts,
  getWeekTemplateTotalHours,
  previewWeekTemplateApplication,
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
});
