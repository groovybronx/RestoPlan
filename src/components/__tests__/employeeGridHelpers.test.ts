import { describe, expect, it } from "vitest";
import type {
  DateInfo,
  ScheduleAlert,
  Shift,
  UnderstaffedSlot,
} from "../../types";
import {
  buildPlanningGridMetrics,
  getAvatarTone,
  getInitials,
  resolveDefaultService,
  sortCellShifts,
} from "../planning/employeeGridHelpers";

function makeShift(overrides: Partial<Shift> = {}): Shift {
  return {
    id: "shift-1",
    weekKey: "2026-06-01",
    employeeId: "emp-1",
    date: "2026-06-01",
    service: "MIDI",
    roleId: "role-1",
    department: "SALLE",
    startTime: "11:00",
    endTime: "15:00",
    status: "WORKED",
    ...overrides,
  };
}

function makeDateInfo(iso: string, dayOfWeek: number): DateInfo {
  return {
    date: new Date(`${iso}T12:00:00Z`),
    iso,
    dayOfWeek,
    label: "Lundi",
    short: "Lun",
    dayNum: Number(iso.slice(-2)),
    monthShort: "juin",
  };
}

describe("employeeGridHelpers", () => {
  describe("getInitials", () => {
    it("returns uppercased first and last name initials", () => {
      expect(getInitials({ firstName: "alice", lastName: "dupont" })).toBe(
        "AD",
      );
    });

    it("trims surrounding whitespace", () => {
      expect(getInitials({ firstName: "  jean ", lastName: "  martin " })).toBe(
        "JM",
      );
    });

    it("handles missing first or last name", () => {
      expect(getInitials({ firstName: "Camille", lastName: "" })).toBe("C");
      expect(getInitials({ firstName: "", lastName: "Moreau" })).toBe("M");
    });

    it("falls back to '?' when both names are blank", () => {
      expect(getInitials({ firstName: "   ", lastName: "" })).toBe("?");
    });
  });

  describe("getAvatarTone", () => {
    it("returns amber palette classes for CUISINE", () => {
      const tone = getAvatarTone("CUISINE");
      expect(tone).toContain("bg-amber-100");
      expect(tone).toContain("text-amber-800");
    });

    it("returns sky palette classes for SALLE", () => {
      const tone = getAvatarTone("SALLE");
      expect(tone).toContain("bg-sky-100");
      expect(tone).toContain("text-sky-800");
    });
  });

  describe("sortCellShifts", () => {
    it("orders MIDI shifts before SOIR shifts without mutating input", () => {
      const soir = makeShift({
        id: "s-soir",
        service: "SOIR",
        startTime: "18:30",
        endTime: "23:00",
      });
      const midi = makeShift({
        id: "s-midi",
        service: "MIDI",
        startTime: "11:30",
        endTime: "15:00",
      });
      const input = [soir, midi];

      const sorted = sortCellShifts(input);

      expect(sorted.map((s) => s.id)).toEqual(["s-midi", "s-soir"]);
      expect(input.map((s) => s.id)).toEqual(["s-soir", "s-midi"]);
    });

    it("sorts shifts within the same service by startTime ascending", () => {
      const late = makeShift({
        id: "late",
        service: "MIDI",
        startTime: "12:00",
        endTime: "15:00",
      });
      const early = makeShift({
        id: "early",
        service: "MIDI",
        startTime: "10:30",
        endTime: "14:00",
      });

      expect(sortCellShifts([late, early]).map((s) => s.id)).toEqual([
        "early",
        "late",
      ]);
    });
  });

  describe("resolveDefaultService", () => {
    it("returns MIDI when both services are active and cell is empty", () => {
      expect(resolveDefaultService(["MIDI", "SOIR"], [])).toBe("MIDI");
    });

    it("returns SOIR when MIDI is already occupied and SOIR is active", () => {
      const midiShift = makeShift({ service: "MIDI" });
      expect(resolveDefaultService(["MIDI", "SOIR"], [midiShift])).toBe("SOIR");
    });

    it("stays on MIDI when MIDI is occupied but SOIR is not active", () => {
      const midiShift = makeShift({ service: "MIDI" });
      expect(resolveDefaultService(["MIDI"], [midiShift])).toBe("MIDI");
    });

    it("returns SOIR when only SOIR is active", () => {
      expect(resolveDefaultService(["SOIR"], [])).toBe("SOIR");
    });

    it("falls back to MIDI when activeServices is empty", () => {
      expect(resolveDefaultService([], [])).toBe("MIDI");
    });
  });

  describe("buildPlanningGridMetrics", () => {
    it("aggregates shifts, conflicts, vacant slots, daily summaries, and totals", () => {
      const weekDates: DateInfo[] = [
        makeDateInfo("2026-06-01", 1),
        makeDateInfo("2026-06-02", 2),
      ];

      const weekShifts: Shift[] = [
        makeShift({
          id: "s1",
          employeeId: "emp-1",
          date: "2026-06-01",
          service: "MIDI",
          startTime: "11:00",
          endTime: "15:00",
          status: "WORKED",
        }),
        makeShift({
          id: "s2",
          employeeId: "emp-1",
          date: "2026-06-01",
          service: "SOIR",
          startTime: "18:00",
          endTime: "22:30",
          status: "WORKED",
        }),
        makeShift({
          id: "s3",
          employeeId: "emp-2",
          date: "2026-06-01",
          service: "SOIR",
          startTime: "19:00",
          endTime: "23:00",
          status: "WORKED",
        }),
        // Non-worked shift should be grouped by emp/date but excluded from worked hours & headcount
        makeShift({
          id: "s4",
          employeeId: "emp-2",
          date: "2026-06-02",
          service: "MIDI",
          startTime: "11:00",
          endTime: "15:00",
          status: "CP",
        }),
      ];

      const alerts: ScheduleAlert[] = [
        {
          id: "a1",
          severity: "ERROR",
          message: "Conflit",
          employeeId: "emp-1",
          date: "2026-06-01",
          service: "SOIR",
        },
        // Alert missing service should be ignored for conflictKeys
        {
          id: "a2",
          severity: "WARNING",
          message: "Heures dépassées",
          employeeId: "emp-1",
        },
      ];

      const understaffedSlots: UnderstaffedSlot[] = [
        {
          dateIso: "2026-06-01",
          service: "MIDI",
          roleId: "role-1",
          needed: 2,
          assigned: 1,
          missing: 1,
        },
        {
          dateIso: "2026-06-02",
          service: "SOIR",
          roleId: "role-2",
          needed: 3,
          assigned: 1,
          missing: 2,
        },
      ];

      const metrics = buildPlanningGridMetrics(weekDates, weekShifts, {
        alerts,
        understaffedSlots,
      });

      expect(metrics.shiftsByEmpDate.get("emp-1_2026-06-01")).toHaveLength(2);
      expect(metrics.shiftsByEmpDate.get("emp-2_2026-06-02")).toHaveLength(1);
      expect(metrics.conflictKeys.has("emp-1_2026-06-01_SOIR")).toBe(true);
      expect(metrics.conflictKeys.size).toBe(1);
      expect(metrics.vacantByDate.get("2026-06-01")).toHaveLength(1);
      expect(metrics.vacantByDate.get("2026-06-02")).toHaveLength(1);
      expect(metrics.totalVacantCount).toBe(3);

      expect(metrics.dailySummary).toEqual([
        { iso: "2026-06-01", count: 2, hours: 12.5 },
        { iso: "2026-06-02", count: 0, hours: 0 },
      ]);
      expect(metrics.totalWeekHours).toBe(12.5);
    });

    it("excludes hidden employees from dailySummary and totalWeekHours", () => {
      const weekDates = [makeDateInfo("2026-06-01", 0)];
      const weekShifts = [
        makeShift({
          id: "s1",
          employeeId: "emp-1",
          date: "2026-06-01",
          startTime: "11:00",
          endTime: "15:00",
          status: "WORKED",
        }),
        makeShift({
          id: "s2",
          employeeId: "emp-2",
          date: "2026-06-01",
          startTime: "18:00",
          endTime: "23:00",
          status: "WORKED",
        }),
      ];

      const metrics = buildPlanningGridMetrics(
        weekDates,
        weekShifts,
        { alerts: [], understaffedSlots: [] },
        new Set(["emp-2"]),
      );

      expect(metrics.dailySummary).toEqual([
        { iso: "2026-06-01", count: 1, hours: 4 },
      ]);
      expect(metrics.totalWeekHours).toBe(4);
      // shiftsByEmpDate still retains all shifts so toggling back on is instant
      expect(metrics.shiftsByEmpDate.get("emp-2_2026-06-01")).toHaveLength(1);
    });
  });
});
