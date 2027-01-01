import { describe, expect, it } from "vitest";
import {
  addDays,
  calculateDurationHours,
  calculateNetShiftHours,
  calculateRestMinutesBetweenShifts,
  formatDateISO,
  formatHours,
  formatServiceLabel,
  getActiveServicesForMode,
  getMondayOfWeek,
  getWeekDateIsoSet,
  getWeekDates,
  parseISODate,
  parseTimeToMinutes,
  shiftMonth,
  toDateInfo,
} from "../time";

describe("time utils", () => {
  it("parses times and tolerates empty values", () => {
    expect(parseTimeToMinutes("11:30")).toBe(690);
    expect(parseTimeToMinutes("")).toBe(0);
  });

  it("computes durations, including shifts crossing midnight", () => {
    expect(calculateDurationHours("11:00", "15:00")).toBe(4);
    expect(calculateDurationHours("18:00", "00:00")).toBe(6);
    expect(calculateDurationHours("18:30", "23:00")).toBe(4.5);
  });

  it("formats hours with a French decimal comma", () => {
    expect(formatHours(7)).toBe("7h");
    expect(formatHours(7.5)).toBe("7,5h");
  });

  it("builds a Monday-anchored week of 7 days", () => {
    const monday = getMondayOfWeek(parseISODate("2026-12-31"));
    expect(formatDateISO(monday)).toBe("2026-12-28");
    const week = getWeekDates(monday);
    expect(week).toHaveLength(7);
    expect(week[6].iso).toBe("2027-01-03");
    expect(week[0].dayOfWeek).toBe(0);
  });

  it("adds days across month boundaries", () => {
    expect(formatDateISO(addDays(parseISODate("2026-12-31"), 1))).toBe(
      "2027-01-01",
    );
  });

  it("shifts months without overflowing short months", () => {
    const jan31 = parseISODate("2027-01-31");
    const next = shiftMonth(jan31, 1);
    expect(next.getMonth()).toBe(1);
    expect(next.getFullYear()).toBe(2027);
    const prev = shiftMonth(parseISODate("2027-03-31"), -1);
    expect(prev.getMonth()).toBe(1);
  });

  it("computes daily rest minutes between SOIR and next-day MIDI shifts", () => {
    expect(calculateRestMinutesBetweenShifts("18:00", "23:00", "11:00")).toBe(
      720,
    );
    expect(calculateRestMinutesBetweenShifts("18:00", "01:00", "11:00")).toBe(
      600,
    );
  });

  it("computes net shift hours with global or overridden meal break", () => {
    expect(
      calculateNetShiftHours(
        { startTime: "11:00", endTime: "15:00" },
        { enableMealBreak: true, defaultBreakMinutes: 30 },
      ),
    ).toBe(3.5);
    expect(
      calculateNetShiftHours(
        { startTime: "11:00", endTime: "15:00", breakMinutes: 0 },
        { enableMealBreak: true, defaultBreakMinutes: 30 },
      ),
    ).toBe(4);
  });

  it("builds DateInfo and ISO week sets consistently", () => {
    const d = parseISODate("2026-12-31");
    const info = toDateInfo(d);
    expect(info.iso).toBe("2026-12-31");
    expect(info.dayOfWeek).toBe(3);
    expect(info.label).toBe("Jeudi");
    const weekSet = getWeekDateIsoSet(d);
    expect(weekSet.size).toBe(7);
    expect(weekSet.has("2026-12-28")).toBe(true);
    expect(weekSet.has("2027-01-03")).toBe(true);
  });

  it("formats service labels for COUPURE and CONTINU modes", () => {
    expect(formatServiceLabel("MIDI", "COUPURE")).toBe("Midi");
    expect(formatServiceLabel("MIDI", "CONTINU")).toBe("Continu");
    expect(formatServiceLabel("SOIR", "CONTINU")).toBe("Soir");
    expect(formatServiceLabel("MIDI", "CONTINU", "short")).toBe("C");
    expect(formatServiceLabel("MIDI", "COUPURE", "short")).toBe("M");
    expect(formatServiceLabel("SOIR", "COUPURE", "short")).toBe("S");
  });

  it("returns active services for each operation mode", () => {
    expect(getActiveServicesForMode("CONTINU")).toEqual(["MIDI"]);
    expect(getActiveServicesForMode("COUPURE")).toEqual(["MIDI", "SOIR"]);
    expect(getActiveServicesForMode("MIXTE")).toEqual(["MIDI", "SOIR"]);
    expect(getActiveServicesForMode(undefined)).toEqual(["MIDI", "SOIR"]);
  });
});
