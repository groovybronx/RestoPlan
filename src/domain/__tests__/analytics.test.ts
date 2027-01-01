import { describe, expect, it } from "vitest";
import { createDefaultDatabase } from "../../data/defaults";
import type { Database, HalfDayConfig, ServiceType, Shift } from "../../types";
import { getWeekDates, parseISODate } from "../../utils/time";
import {
  computeAnalytics,
  computeEmployeeWeekRestMetrics,
  getLongestConsecutiveRestUnits,
  getRequiredRestUnits,
} from "../analytics";

const monday = parseISODate("2026-12-28");
const weekDates = getWeekDates(monday);
const SERVICES: ServiceType[] = ["MIDI", "SOIR"];

const getCfg = (dayOfWeek: number, service: ServiceType): HalfDayConfig => ({
  dayOfWeek,
  service,
  isOpen: dayOfWeek < 2,
  startTime: service === "MIDI" ? "11:00" : "18:00",
  endTime: service === "MIDI" ? "15:00" : "23:00",
  requiredHeadcount: { serveur: 2 },
});

function worked(
  id: string,
  employeeId: string,
  date: string,
  service: ServiceType,
  startTime: string,
  endTime: string,
): Shift {
  return {
    id,
    weekKey: "2026-12-28",
    date,
    service,
    employeeId,
    roleId: "serveur",
    department: "SALLE",
    startTime,
    endTime,
    status: "WORKED",
  };
}

function makeDb(shifts: Shift[]): Database {
  const base = createDefaultDatabase();
  return {
    ...base,
    settings: {
      ...base.settings,
      operationMode: "COUPURE",
      enableDailyRestRule: true,
      minDailyRestHours: 11,
      enableDailyAmplitudeRule: true,
      maxDailyAmplitudeHours: 13,
      enableMealBreak: false,
      defaultBreakMinutes: 30,
      minWeeklyRestDays: 2,
      requireConsecutiveRestDays: false,
    },
    roles: [
      {
        id: "serveur",
        name: "Serveur",
        department: "SALLE",
        color: "#6366f1",
        sortOrder: 1,
      },
    ],
    employees: [
      {
        id: "emp_c",
        firstName: "Claire",
        lastName: "Petit",
        status: "CONTRACT",
        weeklyContractHours: 35,
        maxHoursPerDay: 10,
        maxHoursPerWeek: 10,
        skills: [{ roleId: "serveur", priority: 1 }],
        active: true,
      },
    ],
    shifts,
    absences: [],
  };
}

function analyze(db: Database) {
  return computeAnalytics({
    db,
    periodMode: "WEEK",
    periodDates: weekDates,
    periodShifts: db.shifts,
    weekDates,
    weekShifts: db.shifts,
    activeServices: SERVICES,
    getHalfDayConfig: getCfg,
  });
}

describe("rest helpers", () => {
  it("computes required rest units from days and operation mode", () => {
    expect(getRequiredRestUnits(2, "COUPURE", 14)).toBe(4);
    expect(getRequiredRestUnits(2, "CONTINU", 7)).toBe(2);
    expect(getRequiredRestUnits(0, "COUPURE", 14)).toBe(0);
    expect(getRequiredRestUnits(10, "CONTINU", 7)).toBe(7);
  });

  it("finds the longest run of rest slots", () => {
    expect(getLongestConsecutiveRestUnits(6, new Set([2]))).toBe(3);
    expect(getLongestConsecutiveRestUnits(4, new Set([0, 1, 2, 3]))).toBe(0);
  });

  it("counts rest days only on open slots worked by the employee", () => {
    const shifts = [
      worked("a", "emp_c", "2026-12-28", "MIDI", "11:00", "15:00"),
    ];
    const metrics = computeEmployeeWeekRestMetrics(
      "emp_c",
      weekDates,
      shifts,
      SERVICES,
      "COUPURE",
      2,
      getCfg,
    );
    expect(metrics.totalSlots).toBe(14);
    expect(metrics.workedSlots).toBe(1);
    expect(metrics.restDays).toBe(6.5);
  });
});

describe("computeAnalytics", () => {
  it("aggregates hours and coverage", () => {
    const db = makeDb([
      worked("a", "emp_c", "2026-12-28", "MIDI", "11:00", "15:00"),
      worked("b", "emp_c", "2026-12-28", "SOIR", "18:00", "23:00"),
    ]);
    const result = analyze(db);
    expect(result.employeeHours.emp_c).toBe(9);
    expect(result.employeeDailyHours.emp_c["2026-12-28"]).toBe(9);
    expect(result.totalPlannedHours).toBe(9);
    // 2 open days x (2 heads x 4h + 2 heads x 5h) = 36h
    expect(result.totalNeededHours).toBe(36);
    expect(result.coverageRate).toBe(25);
    expect(result.roleStats.serveur.assignedSlots).toBe(2);
  });

  it("flags understaffed slots with exact missing counts", () => {
    const db = makeDb([
      worked("a", "emp_c", "2026-12-28", "MIDI", "11:00", "15:00"),
    ]);
    const result = analyze(db);
    const slot = result.understaffedSlots.find(
      (s) => s.dateIso === "2026-12-28" && s.service === "MIDI",
    );
    expect(slot).toMatchObject({ needed: 2, assigned: 1, missing: 1 });
    expect(result.understaffedSlots).toHaveLength(4);
    expect(
      result.alerts.some((a) => a.id === "under_2026-12-28_MIDI_serveur"),
    ).toBe(true);
  });

  it("raises an ERROR when daily rest between evening and lunch is too short", () => {
    const db = makeDb([
      worked("a", "emp_c", "2026-12-28", "SOIR", "18:00", "02:00"),
      worked("b", "emp_c", "2026-12-29", "MIDI", "11:00", "15:00"),
    ]);
    const alert = analyze(db).alerts.find((a) =>
      a.id.startsWith("rest_d_emp_c"),
    );
    expect(alert?.severity).toBe("ERROR");
  });

  it("does not raise the daily rest alert when the rule is disabled", () => {
    const db = makeDb([
      worked("a", "emp_c", "2026-12-28", "SOIR", "18:00", "02:00"),
      worked("b", "emp_c", "2026-12-29", "MIDI", "11:00", "15:00"),
    ]);
    db.settings.enableDailyRestRule = false;
    expect(analyze(db).alerts.some((a) => a.id.startsWith("rest_d_"))).toBe(
      false,
    );
  });

  it("warns when weekly hours exceed the employee maximum", () => {
    const db = makeDb([
      worked("a", "emp_c", "2026-12-28", "MIDI", "11:00", "15:00"),
      worked("b", "emp_c", "2026-12-28", "SOIR", "18:00", "23:00"),
      worked("c", "emp_c", "2026-12-29", "MIDI", "11:00", "15:00"),
    ]);
    const alert = analyze(db).alerts.find((a) => a.id === "max_w_emp_c");
    expect(alert).toBeDefined();
  });

  it("deducts global and per-shift meal breaks from effective hours", () => {
    const db = makeDb([
      worked("a", "emp_c", "2026-12-28", "MIDI", "11:00", "15:00"),
      {
        ...worked("b", "emp_c", "2026-12-28", "SOIR", "18:00", "23:00"),
        breakMinutes: 0,
      },
    ]);
    db.settings.enableMealBreak = true;
    db.settings.defaultBreakMinutes = 30;
    const result = analyze(db);
    // 4h - 0.5h = 3.5h, 5h - 0h override = 5h -> 8.5h
    expect(result.employeeHours.emp_c).toBe(8.5);
  });

  it("raises an ERROR when daily amplitude exceeds configured maxDailyAmplitudeHours", () => {
    const db = makeDb([
      worked("a", "emp_c", "2026-12-28", "MIDI", "09:00", "14:00"),
      worked("b", "emp_c", "2026-12-28", "SOIR", "18:00", "23:00"),
    ]);
    db.settings.enableDailyAmplitudeRule = true;
    db.settings.maxDailyAmplitudeHours = 13;
    const result = analyze(db);
    expect(result.alerts.some((a) => a.id === "amp_d_emp_c_2026-12-28")).toBe(
      true,
    );

    db.settings.maxDailyAmplitudeHours = 14;
    const relaxed = analyze(db);
    expect(relaxed.alerts.some((a) => a.id === "amp_d_emp_c_2026-12-28")).toBe(
      false,
    );
  });

  it("flags worked shifts scheduled on an employee fixed rest day", () => {
    const db = makeDb([
      worked("a", "emp_c", "2026-12-28", "MIDI", "11:00", "15:00"),
    ]);
    db.employees[0].fixedSchedule = {
      autoApplyOnAutoSchedule: false,
      shifts: [
        {
          dayOfWeek: 0, // Monday
          service: "MIDI",
          roleId: "serveur",
          department: "SALLE",
          startTime: "11:00",
          endTime: "15:00",
          status: "REST",
        },
      ],
    };
    const result = analyze(db);
    expect(result.alerts.some((a) => a.id === "absence_conflict_a")).toBe(true);
  });
});
