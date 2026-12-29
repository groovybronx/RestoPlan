import { describe, expect, it } from "vitest";
import {
  addDays,
  calculateDurationHours,
  formatDateISO,
  formatHours,
  getMondayOfWeek,
  getWeekDates,
  parseISODate,
  parseTimeToMinutes,
  shiftMonth,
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
});
