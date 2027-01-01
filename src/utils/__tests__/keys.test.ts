import { describe, expect, it } from "vitest";
import {
  dateServiceKey,
  dayServiceKey,
  employeeDateKey,
  employeeSlotKey,
  roleSlotKey,
} from "../keys";

describe("composite slot keys", () => {
  it("builds dayServiceKey consistently", () => {
    expect(dayServiceKey(0, "MIDI")).toBe("0|MIDI");
    expect(dayServiceKey(6, "SOIR")).toBe("6|SOIR");
  });

  it("builds employeeSlotKey for ISO dates and day indices", () => {
    expect(employeeSlotKey("emp_1", "2026-04-20", "MIDI")).toBe(
      "emp_1|2026-04-20|MIDI",
    );
    expect(employeeSlotKey("emp_1", 2, "SOIR")).toBe("emp_1|2|SOIR");
  });

  it("builds roleSlotKey for ISO dates and day indices", () => {
    expect(roleSlotKey("2026-04-20", "SOIR", "chef")).toBe(
      "2026-04-20|SOIR|chef",
    );
    expect(roleSlotKey(4, "MIDI", "barman")).toBe("4|MIDI|barman");
  });

  it("builds employeeDateKey and dateServiceKey", () => {
    expect(employeeDateKey("emp_1", "2026-04-20")).toBe("emp_1|2026-04-20");
    expect(dateServiceKey("2026-04-20", "MIDI")).toBe("2026-04-20|MIDI");
  });
});
