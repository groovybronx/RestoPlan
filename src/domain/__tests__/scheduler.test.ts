import { describe, expect, it } from "vitest";
import { computeAnalytics } from "../analytics";
import {
  autoPlanWeek,
  autoPlanWeekWithSummary,
  copyPreviousWeekShifts,
  fillGapsWithExtras,
} from "../scheduler";
import { createDefaultDatabase } from "../../data/defaults";
import type { Database, HalfDayConfig, ServiceType } from "../../types";
import { getWeekDates, parseISODate } from "../../utils/time";

function makeDb(): Database {
  const base = createDefaultDatabase();
  return {
    ...base,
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
        maxHoursPerWeek: 44,
        skills: [{ roleId: "serveur", priority: 1 }],
        active: true,
      },
      {
        id: "emp_e",
        firstName: "Leo",
        lastName: "Durand",
        status: "EXTRA",
        weeklyContractHours: null,
        maxHoursPerDay: 10,
        maxHoursPerWeek: 35,
        skills: [{ roleId: "serveur", priority: 1 }],
        active: true,
      },
    ],
    shifts: [],
    absences: [
      {
        id: "abs_c",
        employeeId: "emp_c",
        type: "MALADIE",
        startDate: "2026-12-28",
        endDate: "2026-12-28",
      },
    ],
  };
}

const getCfg = (dayOfWeek: number, service: ServiceType): HalfDayConfig => ({
  dayOfWeek,
  service,
  isOpen: dayOfWeek === 0,
  startTime: service === "MIDI" ? "11:00" : "18:00",
  endTime: service === "MIDI" ? "15:00" : "22:00",
  requiredHeadcount: { serveur: 1 },
});

describe("scheduler and analytics with absences", () => {
  const monday = parseISODate("2026-12-28");
  const weekDates = getWeekDates(monday);

  it("autoPlanWeek skips absent contract employee and fills with extra", () => {
    const db = makeDb();
    const planned = autoPlanWeek(
      db,
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      getCfg,
    );
    const midiShift = planned.find(
      (s) => s.date === "2026-12-28" && s.service === "MIDI",
    );
    const soirShift = planned.find(
      (s) => s.date === "2026-12-28" && s.service === "SOIR",
    );
    expect(midiShift?.employeeId).toBe("emp_e");
    expect(soirShift?.employeeId).toBe("emp_e");
  });

  it("fillGapsWithExtras skips employees on fixed rest slots", () => {
    const db = makeDb();
    db.employees = db.employees.map((e) =>
      e.id === "emp_e"
        ? {
            ...e,
            fixedSchedule: {
              autoApplyOnAutoSchedule: false,
              shifts: [
                {
                  dayOfWeek: 0,
                  service: "MIDI",
                  roleId: "serveur",
                  department: "SALLE",
                  startTime: "11:00",
                  endTime: "15:00",
                  status: "REST",
                },
                {
                  dayOfWeek: 0,
                  service: "SOIR",
                  roleId: "serveur",
                  department: "SALLE",
                  startTime: "18:00",
                  endTime: "22:00",
                  status: "REST",
                },
              ],
            },
          }
        : e,
    );
    const result = fillGapsWithExtras(
      db,
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      getCfg,
    );
    expect(result.addedCount).toBe(0);
  });

  it("computeAnalytics emits ERROR alert when worked shift overlaps absence", () => {
    const db: Database = {
      ...makeDb(),
      shifts: [
        {
          id: "sh_conflict",
          weekKey: "2026-12-28",
          date: "2026-12-28",
          service: "MIDI",
          employeeId: "emp_c",
          roleId: "serveur",
          department: "SALLE",
          startTime: "11:00",
          endTime: "15:00",
          status: "WORKED",
        },
      ],
    };

    const analytics = computeAnalytics({
      db,
      periodMode: "WEEK",
      periodDates: weekDates,
      periodShifts: db.shifts,
      weekDates,
      weekShifts: db.shifts,
      activeServices: ["MIDI", "SOIR"],
      getHalfDayConfig: getCfg,
    });

    const conflictAlert = analytics.alerts.find((a) =>
      a.id.startsWith("absence_conflict_"),
    );
    expect(conflictAlert).toBeDefined();
    expect(conflictAlert?.severity).toBe("ERROR");
  });
});

describe("weekly and consecutive rest enforcement", () => {
  const monday = parseISODate("2026-12-28");
  const weekDates = getWeekDates(monday);

  const openAllWeekCfg = (
    dayOfWeek: number,
    service: ServiceType,
  ): HalfDayConfig => ({
    dayOfWeek,
    service,
    isOpen: true,
    startTime: service === "MIDI" ? "11:00" : "18:00",
    endTime: service === "MIDI" ? "15:00" : "22:00",
    requiredHeadcount: { serveur: 1 },
  });

  function makeRestDb(
    minWeeklyRestDays: number,
    requireConsecutiveRestDays: boolean,
  ): Database {
    const base = createDefaultDatabase();
    return {
      ...base,
      settings: {
        ...base.settings,
        operationMode: "COUPURE",
        minWeeklyRestDays,
        requireConsecutiveRestDays,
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
          weeklyContractHours: 56,
          maxHoursPerDay: 12,
          maxHoursPerWeek: 56,
          skills: [{ roleId: "serveur", priority: 1 }],
          active: true,
        },
        {
          id: "emp_e",
          firstName: "Leo",
          lastName: "Durand",
          status: "EXTRA",
          weeklyContractHours: null,
          maxHoursPerDay: 12,
          maxHoursPerWeek: 56,
          skills: [{ roleId: "serveur", priority: 1 }],
          active: true,
        },
      ],
      shifts: [],
      absences: [],
    };
  }

  it("autoPlanWeek strictly enforces minWeeklyRestDays for contract employees", () => {
    const db = makeRestDb(2, false);
    const planned = autoPlanWeek(
      db,
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      openAllWeekCfg,
    );

    const contractShifts = planned.filter((s) => s.employeeId === "emp_c");
    const extraShifts = planned.filter((s) => s.employeeId === "emp_e");
    // 14 total half-days - 4 required rest half-days = max 10 shifts for contract employee
    expect(contractShifts.length).toBe(10);
    expect(extraShifts.length).toBe(4);
  });

  it("autoPlanWeek strictly preserves consecutive rest days when requireConsecutiveRestDays is enabled", () => {
    const db = makeRestDb(2, true);
    const planned = autoPlanWeek(
      db,
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      openAllWeekCfg,
    );

    const contractShifts = planned.filter((s) => s.employeeId === "emp_c");
    const extraShifts = planned.filter((s) => s.employeeId === "emp_e");
    expect(contractShifts.length).toBe(10);
    expect(extraShifts.length).toBe(4);

    // Verify no consecutive rest alert is emitted for the generated schedule
    const analytics = computeAnalytics({
      db: { ...db, shifts: planned },
      periodMode: "WEEK",
      periodDates: weekDates,
      periodShifts: planned,
      weekDates,
      weekShifts: planned,
      activeServices: ["MIDI", "SOIR"],
      getHalfDayConfig: openAllWeekCfg,
    });
    expect(
      analytics.alerts.find((a) => a.id === "rest_consec_emp_c"),
    ).toBeUndefined();
    expect(analytics.employeeRestDays.emp_c).toBe(2);
  });

  it("computeAnalytics emits WARNING when rest days are split and requireConsecutiveRestDays is enabled", () => {
    const db = makeRestDb(2, true);
    // Work all days except Monday (2 half-days) and Sunday (2 half-days) -> 2 days total, not consecutive
    const shifts = weekDates
      .filter((d) => d.dayOfWeek !== 0 && d.dayOfWeek !== 6)
      .flatMap((d) =>
        (["MIDI", "SOIR"] as const).map((service) => ({
          id: `sh_${d.iso}_${service}`,
          weekKey: "2026-12-28",
          date: d.iso,
          service,
          employeeId: "emp_c",
          roleId: "serveur",
          department: "SALLE" as const,
          startTime: service === "MIDI" ? "11:00" : "18:00",
          endTime: service === "MIDI" ? "15:00" : "22:00",
          status: "WORKED" as const,
        })),
      );

    const analytics = computeAnalytics({
      db: { ...db, shifts },
      periodMode: "WEEK",
      periodDates: weekDates,
      periodShifts: shifts,
      weekDates,
      weekShifts: shifts,
      activeServices: ["MIDI", "SOIR"],
      getHalfDayConfig: openAllWeekCfg,
    });

    const consecAlert = analytics.alerts.find(
      (a) => a.id === "rest_consec_emp_c",
    );
    expect(consecAlert).toBeDefined();
    expect(consecAlert?.severity).toBe("WARNING");
    expect(analytics.employeeRestDays.emp_c).toBe(2);
  });

  it("integrates closed slots into consecutive rest blocks", () => {
    const db = makeRestDb(2, true);
    // Monday MIDI (slot 0) is closed -> slots 0,1,2,3 form 2 consecutive rest days
    // using only 3 open half-days instead of 4.
    const monMidiClosedCfg = (
      dayOfWeek: number,
      service: ServiceType,
    ): HalfDayConfig => ({
      dayOfWeek,
      service,
      isOpen: !(dayOfWeek === 0 && service === "MIDI"),
      startTime: service === "MIDI" ? "11:00" : "18:00",
      endTime: service === "MIDI" ? "15:00" : "22:00",
      requiredHeadcount: { serveur: 1 },
    });

    const planned = autoPlanWeek(
      db,
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      monMidiClosedCfg,
    );

    const contractShifts = planned.filter((s) => s.employeeId === "emp_c");
    // 13 open half-days, but since Mon MIDI (closed) counts as rest,
    // resting Mon MIDI..Tue SOIR lets emp_c work all 10 remaining open half-days.
    expect(contractShifts.length).toBe(10);

    const analytics = computeAnalytics({
      db: { ...db, shifts: planned },
      periodMode: "WEEK",
      periodDates: weekDates,
      periodShifts: planned,
      weekDates,
      weekShifts: planned,
      activeServices: ["MIDI", "SOIR"],
      getHalfDayConfig: monMidiClosedCfg,
    });
    expect(
      analytics.alerts.find((a) => a.id === "rest_consec_emp_c"),
    ).toBeUndefined();
    expect(analytics.employeeRestDays.emp_c).toBe(2);
  });

  it("spreads consecutive rest blocks across contract employees instead of blocking everyone on the same days", () => {
    const base = createDefaultDatabase();
    const db: Database = {
      ...base,
      settings: {
        ...base.settings,
        operationMode: "COUPURE",
        enableMealBreak: false,
        minWeeklyRestDays: 2,
        requireConsecutiveRestDays: true,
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
          id: "emp_1",
          firstName: "Alice",
          lastName: "One",
          status: "CONTRACT",
          weeklyContractHours: 40,
          maxHoursPerDay: 12,
          maxHoursPerWeek: 48,
          skills: [{ roleId: "serveur", priority: 1 }],
          active: true,
        },
        {
          id: "emp_2",
          firstName: "Bob",
          lastName: "Two",
          status: "CONTRACT",
          weeklyContractHours: 40,
          maxHoursPerDay: 12,
          maxHoursPerWeek: 48,
          skills: [{ roleId: "serveur", priority: 1 }],
          active: true,
        },
      ],
      shifts: [],
      absences: [],
    };

    const planned = autoPlanWeek(
      db,
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      openAllWeekCfg,
    );

    const analytics = computeAnalytics({
      db: { ...db, shifts: planned },
      periodMode: "WEEK",
      periodDates: weekDates,
      periodShifts: planned,
      weekDates,
      weekShifts: planned,
      activeServices: ["MIDI", "SOIR"],
      getHalfDayConfig: openAllWeekCfg,
    });

    expect(
      analytics.alerts.find((a) => a.id.startsWith("rest_consec_")),
    ).toBeUndefined();
    // 14 open slots * 4h = 56h total demand -> balanced 28h each with 100% coverage
    expect(analytics.employeeHours.emp_1).toBe(28);
    expect(analytics.employeeHours.emp_2).toBe(28);
    expect(analytics.understaffedSlots.length).toBe(0);
  });

  it("tops up under-target contract employee when closer to weeklyContractHours and within maxHoursPerWeek", () => {
    const base = createDefaultDatabase();
    const db: Database = {
      ...base,
      settings: {
        ...base.settings,
        operationMode: "COUPURE",
        enableMealBreak: false,
        minWeeklyRestDays: 2,
        requireConsecutiveRestDays: true,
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
          maxHoursPerDay: 12,
          maxHoursPerWeek: 44,
          skills: [{ roleId: "serveur", priority: 1 }],
          active: true,
        },
      ],
      shifts: [],
      absences: [],
    };

    const fourAndHalfCfg = (
      dayOfWeek: number,
      service: ServiceType,
    ): HalfDayConfig => ({
      dayOfWeek,
      service,
      isOpen: true,
      startTime: service === "MIDI" ? "10:30" : "18:00",
      endTime: service === "MIDI" ? "15:00" : "22:30",
      requiredHeadcount: { serveur: 1 },
    });

    const planned = autoPlanWeek(
      db,
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      fourAndHalfCfg,
    );

    const analytics = computeAnalytics({
      db: { ...db, shifts: planned },
      periodMode: "WEEK",
      periodDates: weekDates,
      periodShifts: planned,
      weekDates,
      weekShifts: planned,
      activeServices: ["MIDI", "SOIR"],
      getHalfDayConfig: fourAndHalfCfg,
    });

    // 7 * 4.5 = 31.5 (dist 3.5) vs 8 * 4.5 = 36 (dist 1.0) -> must choose 36h!
    expect(analytics.employeeHours.emp_c).toBe(36);
    expect(
      analytics.alerts.find((a) => a.id === "rest_consec_emp_c"),
    ).toBeUndefined();
  });

  it("enforces enableDailyRestRule in autoPlanWeek and fillGapsWithExtras", () => {
    const base = createDefaultDatabase();
    const db: Database = {
      ...base,
      settings: {
        ...base.settings,
        operationMode: "COUPURE",
        enableDailyRestRule: true,
        minDailyRestHours: 11,
        minWeeklyRestDays: 0,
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
          maxHoursPerDay: 12,
          maxHoursPerWeek: 44,
          skills: [{ roleId: "serveur", priority: 1 }],
          active: true,
        },
        {
          id: "emp_e",
          firstName: "Leo",
          lastName: "Durand",
          status: "EXTRA",
          weeklyContractHours: null,
          maxHoursPerDay: 12,
          maxHoursPerWeek: 44,
          skills: [{ roleId: "serveur", priority: 1 }],
          active: true,
        },
      ],
      shifts: [],
      absences: [],
    };

    // 00:00 -> 10:30 is only 10h30 (< 11h)
    const tightCfg = (
      dayOfWeek: number,
      service: ServiceType,
    ): HalfDayConfig => ({
      dayOfWeek,
      service,
      isOpen: dayOfWeek === 0 || dayOfWeek === 1,
      startTime: service === "MIDI" ? "10:30" : "18:00",
      endTime: service === "MIDI" ? "15:00" : "00:00",
      requiredHeadcount: { serveur: 1 },
    });

    const planned = autoPlanWeek(
      db,
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      tightCfg,
    );
    const analytics = computeAnalytics({
      db: { ...db, shifts: planned },
      periodMode: "WEEK",
      periodDates: weekDates,
      periodShifts: planned,
      weekDates,
      weekShifts: planned,
      activeServices: ["MIDI", "SOIR"],
      getHalfDayConfig: tightCfg,
    });
    expect(
      analytics.alerts.find((a) => a.id.startsWith("rest_d_")),
    ).toBeUndefined();

    const extraResult = fillGapsWithExtras(
      { ...db, shifts: [] },
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      tightCfg,
    );
    const extraAnalytics = computeAnalytics({
      db: { ...db, shifts: extraResult.shifts },
      periodMode: "WEEK",
      periodDates: weekDates,
      periodShifts: extraResult.shifts,
      weekDates,
      weekShifts: extraResult.shifts,
      activeServices: ["MIDI", "SOIR"],
      getHalfDayConfig: tightCfg,
    });
    expect(
      extraAnalytics.alerts.find((a) => a.id.startsWith("rest_d_")),
    ).toBeUndefined();
  });

  it("handles default restaurant config with consecutive rest enabled without any rest violations", () => {
    const base = createDefaultDatabase();
    const db: Database = {
      ...base,
      settings: {
        ...base.settings,
        requireConsecutiveRestDays: true,
      },
      shifts: [],
    };
    const cfgGetter = (
      dayOfWeek: number,
      service: ServiceType,
    ): HalfDayConfig => {
      const found = db.settings.scheduleConfig.find(
        (c) => c.dayOfWeek === dayOfWeek && c.service === service,
      );
      if (!found) {
        throw new Error(`Missing config for ${dayOfWeek} ${service}`);
      }
      return found;
    };

    const planned = autoPlanWeek(
      db,
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      cfgGetter,
    );
    const analytics = computeAnalytics({
      db: { ...db, shifts: planned },
      periodMode: "WEEK",
      periodDates: weekDates,
      periodShifts: planned,
      weekDates,
      weekShifts: planned,
      activeServices: ["MIDI", "SOIR"],
      getHalfDayConfig: cfgGetter,
    });

    const restViolations = analytics.alerts.filter(
      (a) => a.id.startsWith("rest_w_") || a.id.startsWith("rest_consec_"),
    );
    expect(restViolations).toEqual([]);
    // Default restaurant hours (10:30-15:00 + 18:00-00:00 = 13h30 amplitude)
    // must still allow double shifts when enableDailyAmplitudeRule is false.
    const daysWithTwoShifts = new Set<string>();
    const byEmpDate = new Map<string, number>();
    for (const s of planned) {
      if (s.status !== "WORKED") continue;
      const key = `${s.employeeId}|${s.date}`;
      const count = (byEmpDate.get(key) ?? 0) + 1;
      byEmpDate.set(key, count);
      if (count >= 2) daysWithTwoShifts.add(key);
    }
    expect(daysWithTwoShifts.size).toBeGreaterThan(0);
  });

  it("autoPlanWeekWithSummary preserves locked shifts and auto-injects fixed schedules", () => {
    const db = makeDb();
    db.absences = [];
    db.employees[0].fixedSchedule = {
      autoApplyOnAutoSchedule: true,
      shifts: [
        {
          dayOfWeek: 0,
          service: "MIDI",
          roleId: "serveur",
          department: "SALLE",
          startTime: "11:00",
          endTime: "15:00",
          status: "WORKED",
        },
      ],
    };
    const monday = parseISODate("2026-12-28");
    const weekDates = getWeekDates(monday);

    const result = autoPlanWeekWithSummary(
      db,
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      getCfg,
    );

    expect(result.injectedFixedCount).toBe(1);
    expect(result.skippedFixedConflicts).toBe(0);
    const midiShift = result.shifts.find(
      (s) => s.date === "2026-12-28" && s.service === "MIDI",
    );
    expect(midiShift?.employeeId).toBe("emp_c");
    expect(midiShift?.isLocked).toBe(true);
  });

  it("copyPreviousWeekShifts preserves locked shifts on target week", () => {
    const db = makeDb();
    const monday = parseISODate("2026-12-28");
    const weekDates = getWeekDates(monday);
    db.shifts = [
      {
        id: "prev_1",
        weekKey: "2026-12-21",
        date: "2026-12-21",
        service: "MIDI",
        employeeId: "emp_c",
        roleId: "serveur",
        department: "SALLE",
        startTime: "11:00",
        endTime: "15:00",
        status: "WORKED",
        isLocked: true,
      },
      {
        id: "cur_locked",
        weekKey: "2026-12-28",
        date: "2026-12-28",
        service: "MIDI",
        employeeId: "emp_c",
        roleId: "serveur",
        department: "SALLE",
        startTime: "10:00",
        endTime: "14:00",
        status: "WORKED",
        isLocked: true,
      },
    ];

    const copied = copyPreviousWeekShifts(db, monday, weekDates);
    expect(copied.copiedCount).toBe(0);
    const kept = copied.shifts.find((s) => s.id === "cur_locked");
    expect(kept?.startTime).toBe("10:00");
    expect(kept?.isLocked).toBe(true);
  });
});
