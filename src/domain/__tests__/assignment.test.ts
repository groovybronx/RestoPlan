import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../../data/defaults";
import type { Employee, Shift } from "../../types";
import { rankCandidatesForSlot } from "../assignment";

function makeEmp(overrides: Partial<Employee> & { id: string }): Employee {
  return {
    firstName: overrides.id,
    lastName: "Test",
    status: "CONTRACT",
    weeklyContractHours: 35,
    maxHoursPerDay: 12,
    maxHoursPerWeek: 44,
    skills: [{ roleId: "serveur", priority: 1 }],
    active: true,
    ...overrides,
  };
}

function makeShift(overrides: Partial<Shift> & { id: string }): Shift {
  return {
    weekKey: "2026-12-28",
    date: "2026-12-28",
    service: "MIDI",
    employeeId: "emp_a",
    roleId: "serveur",
    department: "SALLE",
    startTime: "10:30",
    endTime: "15:00",
    status: "WORKED",
    ...overrides,
  };
}

describe("rankCandidatesForSlot", () => {
  it("prioritizes CONTRACT employees with the largest contract hours deficit", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      enableMealBreak: false,
      enableDailyRestRule: true,
      minDailyRestHours: 11,
      enableDailyAmplitudeRule: true,
      maxDailyAmplitudeHours: 13,
    };

    const empFull = makeEmp({ id: "emp_full", firstName: "Alice" });
    const empBehind = makeEmp({ id: "emp_behind", firstName: "Bob" });
    const extra = makeEmp({
      id: "ext_1",
      firstName: "Zoe",
      status: "EXTRA",
      weeklyContractHours: null,
    });

    const shifts: Shift[] = [
      makeShift({
        id: "s1",
        employeeId: "emp_full",
        date: "2026-12-28",
        service: "MIDI",
        startTime: "10:00",
        endTime: "20:00",
      }),
      makeShift({
        id: "s2",
        employeeId: "emp_behind",
        date: "2026-12-28",
        service: "MIDI",
        startTime: "10:00",
        endTime: "14:00",
      }),
    ];

    const ranked = rankCandidatesForSlot({
      employees: [extra, empFull, empBehind],
      allShifts: shifts,
      absences: [],
      settings,
      dateIso: "2026-12-29",
      dayOfWeek: 1,
      service: "MIDI",
      roleId: "serveur",
      startTime: "10:30",
      endTime: "15:00",
    });

    expect(ranked.map((r) => r.employee.id)).toEqual([
      "emp_behind",
      "emp_full",
      "ext_1",
    ]);
    expect(ranked[0].contractDeficit).toBe(31);
    expect(ranked[1].contractDeficit).toBe(25);
  });

  it("places blocked employees (fixed rest day, amplitude, daily rest) at the bottom with dynamic reasons", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      enableMealBreak: false,
      enableDailyRestRule: true,
      minDailyRestHours: 12,
      enableDailyAmplitudeRule: true,
      maxDailyAmplitudeHours: 10,
    };

    const empOk = makeEmp({ id: "ok", firstName: "Claire" });
    const empFixedRest = makeEmp({
      id: "rest",
      firstName: "David",
      fixedSchedule: {
        autoApplyOnAutoSchedule: false,
        shifts: [
          {
            dayOfWeek: 1, // Tuesday
            service: "MIDI",
            roleId: "serveur",
            department: "SALLE",
            startTime: "11:00",
            endTime: "15:00",
            status: "REST",
          },
          {
            dayOfWeek: 1,
            service: "SOIR",
            roleId: "serveur",
            department: "SALLE",
            startTime: "18:00",
            endTime: "22:00",
            status: "REST",
          },
        ],
      },
    });
    const empShortRest = makeEmp({ id: "short_rest", firstName: "Eva" });
    const empAmplitude = makeEmp({ id: "amp", firstName: "Frank" });

    const shifts: Shift[] = [
      // Eva finishes Monday 23:00 -> Tuesday 10:30 = 11h30 (< configured 12h)
      makeShift({
        id: "eva_mon",
        employeeId: "short_rest",
        date: "2026-12-28",
        service: "SOIR",
        startTime: "18:00",
        endTime: "23:00",
      }),
      // Frank works Tuesday 18:00-23:00 -> adding 10:30-15:00 gives 12h30 (> configured 10h)
      makeShift({
        id: "frank_tue",
        employeeId: "amp",
        date: "2026-12-29",
        service: "SOIR",
        startTime: "18:00",
        endTime: "23:00",
      }),
    ];

    const ranked = rankCandidatesForSlot({
      employees: [empFixedRest, empShortRest, empAmplitude, empOk],
      allShifts: shifts,
      absences: [],
      settings,
      dateIso: "2026-12-29",
      dayOfWeek: 1,
      service: "MIDI",
      roleId: "serveur",
      startTime: "10:30",
      endTime: "15:00",
    });

    expect(ranked[0].employee.id).toBe("ok");
    expect(ranked[0].blocked).toBe(false);

    const byId = new Map(ranked.map((r) => [r.employee.id, r]));
    expect(byId.get("rest")?.blocked).toBe(true);
    expect(byId.get("rest")?.reasons).toContain("Repos fixe");

    expect(byId.get("short_rest")?.blocked).toBe(true);
    expect(byId.get("short_rest")?.reasons).toContain("Repos < 12h");

    expect(byId.get("amp")?.blocked).toBe(true);
    expect(byId.get("amp")?.reasons).toContain("Amplitude > 10h");
  });
});
