import { describe, expect, it } from "vitest";
import type { Shift } from "../../types";
import { ShiftBook } from "../shiftBook";

function makeShift(overrides: Partial<Shift> = {}): Shift {
  return {
    id: "sh_1",
    weekKey: "2026-W52",
    employeeId: "emp_1",
    roleId: "role_salle",
    department: "SALLE",
    date: "2026-12-21",
    service: "MIDI",
    startTime: "10:00",
    endTime: "15:00",
    status: "WORKED",
    ...overrides,
  };
}

describe("ShiftBook", () => {
  const weekDates = new Set(["2026-12-21", "2026-12-22"]);

  it("tracks weekly and daily worked hours ignoring non-WORKED shifts and out-of-week dates", () => {
    const book = new ShiftBook(
      [
        makeShift({
          id: "s1",
          date: "2026-12-21",
          startTime: "10:00",
          endTime: "15:00",
        }),
        makeShift({
          id: "s2",
          date: "2026-12-21",
          service: "SOIR",
          startTime: "18:00",
          endTime: "22:00",
        }),
        makeShift({
          id: "s3",
          date: "2026-12-22",
          status: "REST",
          startTime: "10:00",
          endTime: "15:00",
        }),
        makeShift({
          id: "s4",
          date: "2026-12-28",
          startTime: "10:00",
          endTime: "14:00",
        }),
      ],
      weekDates,
    );

    expect(book.weeklyHours("emp_1")).toBe(9);
    expect(book.dailyHours("emp_1", "2026-12-21")).toBe(9);
    expect(book.dailyHours("emp_1", "2026-12-22")).toBe(0);
    expect(book.assignedCount("2026-12-21", "MIDI", "role_salle")).toBe(1);
    expect(book.assignedCount("2026-12-22", "MIDI", "role_salle")).toBe(0);
  });

  it("updates indices cleanly on add() and reassign()", () => {
    const book = new ShiftBook(
      [
        makeShift({
          id: "s1",
          employeeId: "emp_1",
          startTime: "10:00",
          endTime: "14:00",
        }),
      ],
      weekDates,
    );

    book.reassign(0, "emp_2");
    expect(book.weeklyHours("emp_1")).toBe(0);
    expect(book.weeklyHours("emp_2")).toBe(4);
    expect(book.isBooked("emp_1", "2026-12-21", "MIDI")).toBe(false);
    expect(book.isBooked("emp_2", "2026-12-21", "MIDI")).toBe(true);
    expect(book.findWorked("emp_2", "2026-12-21", "MIDI")?.id).toBe("s1");

    book.add(
      makeShift({
        id: "s2",
        employeeId: "emp_2",
        service: "SOIR",
        startTime: "18:00",
        endTime: "23:00",
      }),
    );
    expect(book.weeklyHours("emp_2")).toBe(9);
    expect(book.assignedCount("2026-12-21", "SOIR", "role_salle")).toBe(1);
  });

  it("treats any status as booked while findWorked returns only WORKED shifts", () => {
    const book = new ShiftBook(
      [makeShift({ id: "s1", status: "CP" })],
      weekDates,
    );

    expect(book.isBooked("emp_1", "2026-12-21", "MIDI")).toBe(true);
    expect(book.findWorked("emp_1", "2026-12-21", "MIDI")).toBeUndefined();
  });
});
