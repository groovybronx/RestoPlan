import { describe, expect, it } from "vitest";
import { computeAnalytics } from "../analytics";
import { autoPlanWeek, fillGapsWithExtras } from "../scheduler";
import { createDefaultDatabase } from "../../storage/database";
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
    unavailabilities: [
      {
        id: "unav_e",
        employeeId: "emp_e",
        dayOfWeek: 0,
        service: "SOIR",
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

  it("autoPlanWeek skips absent contract employee and unavailable extra", () => {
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
    expect(soirShift).toBeUndefined();
  });

  it("fillGapsWithExtras respects recurring unavailability", () => {
    const db = makeDb();
    const result = fillGapsWithExtras(
      db,
      monday,
      weekDates,
      ["MIDI", "SOIR"],
      getCfg,
    );
    expect(result.addedCount).toBe(1);
    expect(result.shifts[0].service).toBe("MIDI");
    expect(result.shifts[0].employeeId).toBe("emp_e");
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
