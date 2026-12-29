import { describe, expect, it } from "vitest";
import { applyDatabaseImport, parseImportJsonText } from "../importExport";
import { createDefaultDatabase, createEmptyDatabase } from "../database";

describe("importExport", () => {
  it("preserves empty employees array when importing a fresh onboarded database", () => {
    const emptyDb = createEmptyDatabase({ restaurantName: "Bistrot Neuf" });
    const res = parseImportJsonText(JSON.stringify(emptyDb));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.database.settings.restaurantName).toBe("Bistrot Neuf");
      expect(res.database.employees).toEqual([]);
      expect(res.database.shifts).toEqual([]);
      expect(res.counts.employees).toBe(0);
    }
  });
  it("rejects invalid JSON syntax", () => {
    const res = parseImportJsonText("{not-json");
    expect(res.ok).toBe(false);
  });

  it("rejects payloads missing required id fields", () => {
    const res = parseImportJsonText(
      JSON.stringify({
        employees: [{ firstName: "SansId" }],
      }),
    );
    expect(res.ok).toBe(false);
  });

  it("validates a complete exported database payload", () => {
    const db = createDefaultDatabase();
    const res = parseImportJsonText(JSON.stringify(db));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.counts.employees).toBe(db.employees.length);
      expect(res.counts.shifts).toBe(db.shifts.length);
    }
  });

  it("merges incoming records by ID without dropping existing ones", () => {
    const current = createDefaultDatabase();
    const existingCount = current.absences.length;
    const incoming = {
      ...current,
      absences: [
        {
          id: "abs_new",
          employeeId: current.employees[0].id,
          type: "CONGE_PAYE" as const,
          startDate: "2026-12-28",
          endDate: "2026-12-29",
        },
      ],
    };

    const merged = applyDatabaseImport(current, incoming, "merge");
    expect(merged.absences.length).toBe(existingCount + 1);
    expect(merged.employees.length).toBe(current.employees.length);
  });

  it("replaces entire database in replace mode", () => {
    const current = createDefaultDatabase();
    const incoming = {
      ...current,
      shifts: [],
      absences: [],
    };
    const replaced = applyDatabaseImport(current, incoming, "replace");
    expect(replaced.shifts).toEqual([]);
  });
});
