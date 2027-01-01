import { describe, expect, it } from "vitest";
import {
  applyDatabaseImport,
  EXPORT_SCHEMA_VERSION,
  parseImportJsonText,
  serializeDatabaseExport,
} from "../importExport";
import {
  createDefaultDatabase,
  createEmptyDatabase,
} from "../../data/defaults";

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

  it("writes the schema version and round-trips through the importer", () => {
    const db = createDefaultDatabase();
    const text = serializeDatabaseExport(db);
    expect(JSON.parse(text).schemaVersion).toBe(EXPORT_SCHEMA_VERSION);
    const res = parseImportJsonText(text);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.database).not.toHaveProperty("schemaVersion");
      expect(res.counts.employees).toBe(db.employees.length);
    }
  });

  it("still accepts legacy exports without schemaVersion", () => {
    const res = parseImportJsonText(JSON.stringify(createDefaultDatabase()));
    expect(res.ok).toBe(true);
  });

  it("rejects exports from a newer schema version", () => {
    const res = parseImportJsonText(
      JSON.stringify({ ...createDefaultDatabase(), schemaVersion: 99 }),
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("plus récente");
  });

  it("rejects an invalid schemaVersion value", () => {
    const res = parseImportJsonText(
      JSON.stringify({ ...createDefaultDatabase(), schemaVersion: "1" }),
    );
    expect(res.ok).toBe(false);
  });

  it("rejects absences with an unknown absence type", () => {
    const res = parseImportJsonText(
      JSON.stringify({
        absences: [
          {
            id: "abs_bad",
            employeeId: "emp_1",
            type: "OTHER",
            startDate: "2026-12-28",
            endDate: "2026-12-29",
          },
        ],
      }),
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("type");
  });

  it("preserves current settings and customized roles when merge-importing a partial export", () => {
    const base = createDefaultDatabase();
    const current = {
      ...base,
      settings: { ...base.settings, restaurantName: "Mon Bistrot Custom" },
      roles: base.roles.map((r, idx) =>
        idx === 0 ? { ...r, name: "Poste Personnalisé" } : r,
      ),
    };
    const partial = parseImportJsonText(
      JSON.stringify({
        absences: [
          {
            id: "abs_partial",
            employeeId: current.employees[0].id,
            type: "MALADIE",
            startDate: "2026-12-28",
            endDate: "2026-12-28",
          },
        ],
      }),
    );
    expect(partial.ok).toBe(true);
    if (partial.ok) {
      const merged = applyDatabaseImport(
        current,
        partial.database,
        "merge",
        partial.mergeHints,
      );
      expect(merged.settings.restaurantName).toBe("Mon Bistrot Custom");
      expect(merged.roles[0].name).toBe("Poste Personnalisé");
      expect(merged.absences.some((a) => a.id === "abs_partial")).toBe(true);
    }
  });

  it("preserves an explicit empty roles array instead of restoring DEFAULT_ROLES", () => {
    const res = parseImportJsonText(JSON.stringify({ roles: [] }));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.database.roles).toEqual([]);
      expect(res.mergeHints.hasRoles).toBe(true);
      expect(res.counts.roles).toBe(0);
    }
  });

  it("clones DEFAULT_ROLES when roles key is absent so mutations do not corrupt defaults", () => {
    const res1 = parseImportJsonText(JSON.stringify({ employees: [] }));
    const res2 = parseImportJsonText(JSON.stringify({ employees: [] }));
    expect(res1.ok && res2.ok).toBe(true);
    if (res1.ok && res2.ok) {
      expect(res1.database.roles).not.toBe(res2.database.roles);
      expect(res1.database.roles[0]).not.toBe(res2.database.roles[0]);
    }
  });

  it("rejects settings with invalid field types or null scheduleConfig", () => {
    const badNum = parseImportJsonText(
      JSON.stringify({ settings: { minDailyRestHours: "11" } }),
    );
    expect(badNum.ok).toBe(false);

    const nullSchedule = parseImportJsonText(
      JSON.stringify({ settings: { scheduleConfig: null } }),
    );
    expect(nullSchedule.ok).toBe(false);

    const badSettingsType = parseImportJsonText(
      JSON.stringify({ settings: "invalid" }),
    );
    expect(badSettingsType.ok).toBe(false);
  });

  it("rejects malformed ISO dates and HH:MM times in shifts, absences, and lockedDates", () => {
    const badShiftDate = parseImportJsonText(
      JSON.stringify({ shifts: [{ id: "s1", date: "21/12/2026" }] }),
    );
    expect(badShiftDate.ok).toBe(false);

    const badShiftTime = parseImportJsonText(
      JSON.stringify({
        shifts: [
          {
            id: "s1",
            date: "2026-12-21",
            startTime: "25:99",
            endTime: "15:00",
          },
        ],
      }),
    );
    expect(badShiftTime.ok).toBe(false);

    const badAbsenceDate = parseImportJsonText(
      JSON.stringify({
        absences: [
          {
            id: "a1",
            employeeId: "e1",
            type: "CONGE_PAYE",
            startDate: "invalid",
            endDate: "2026-12-29",
          },
        ],
      }),
    );
    expect(badAbsenceDate.ok).toBe(false);

    const badLockedDate = parseImportJsonText(
      JSON.stringify({ lockedDates: ["not-a-date"] }),
    );
    expect(badLockedDate.ok).toBe(false);
  });

  it("round-trips weekTemplates through JSON export/import and merges by id", () => {
    const db = createEmptyDatabase();
    db.weekTemplates = [
      {
        id: "wtpl_1",
        name: "Basse saison",
        color: "#6366f1",
        isDefault: true,
        createdAt: "2026-01-01T10:00:00.000Z",
        shifts: [
          {
            id: "wtsh_1",
            dayOfWeek: 0,
            service: "MIDI",
            employeeId: "emp_1",
            roleId: "role_srv",
            department: "SALLE",
            startTime: "11:00",
            endTime: "15:00",
            status: "WORKED",
          },
        ],
      },
    ];
    db.weekTemplateAssignments = { "2026-07-06": "wtpl_1" };

    const exported = serializeDatabaseExport(db);
    const parsed = parseImportJsonText(exported);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.database.weekTemplates).toHaveLength(1);
    expect(parsed.database.weekTemplates?.[0].name).toBe("Basse saison");
    expect(parsed.database.weekTemplateAssignments).toEqual({
      "2026-07-06": "wtpl_1",
    });

    const merged = applyDatabaseImport(
      {
        ...db,
        weekTemplates: [
          {
            id: "wtpl_2",
            name: "Haute saison",
            color: "#f59e0b",
            createdAt: "2026-01-02T10:00:00.000Z",
            shifts: [],
          },
        ],
        weekTemplateAssignments: { "2026-08-03": "wtpl_2" },
      },
      parsed.database,
      "merge",
      parsed.mergeHints,
    );
    expect(merged.weekTemplates).toHaveLength(2);
    expect(merged.weekTemplateAssignments).toEqual({
      "2026-08-03": "wtpl_2",
      "2026-07-06": "wtpl_1",
    });
  });

  it("round-trips Shift.isLocked and Employee.fixedSchedule and rejects invalid shapes", () => {
    const db = createDefaultDatabase();
    db.employees[0] = {
      ...db.employees[0],
      fixedSchedule: {
        autoApplyOnAutoSchedule: true,
        shifts: [
          {
            dayOfWeek: 0,
            service: "MIDI",
            roleId: db.roles[0].id,
            department: db.roles[0].department,
            startTime: "11:00",
            endTime: "15:00",
            status: "WORKED",
          },
        ],
      },
    };
    if (db.shifts[0]) {
      db.shifts[0] = { ...db.shifts[0], isLocked: true };
    }

    const exported = serializeDatabaseExport(db);
    const parsed = parseImportJsonText(exported);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.database.employees[0].fixedSchedule).toEqual(
        db.employees[0].fixedSchedule,
      );
      if (db.shifts[0]) {
        expect(parsed.database.shifts[0].isLocked).toBe(true);
      }
    }

    const invalid = parseImportJsonText(
      JSON.stringify({
        ...db,
        employees: [
          {
            ...db.employees[0],
            fixedSchedule: { autoApplyOnAutoSchedule: "yes", shifts: [] },
          },
        ],
      }),
    );
    expect(invalid.ok).toBe(false);
  });

  it("migrates legacy fixedRestDays arrays into fixedSchedule REST entries on import", () => {
    const db = createDefaultDatabase();
    const legacyPayload = {
      ...db,
      employees: [
        {
          ...db.employees[0],
          fixedRestDays: [2, 3],
        },
      ],
    };

    const parsed = parseImportJsonText(JSON.stringify(legacyPayload));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const emp = parsed.database.employees[0];
      expect(emp).not.toHaveProperty("fixedRestDays");
      expect(
        emp.fixedSchedule?.shifts.filter((s) => s.status === "REST"),
      ).toHaveLength(4);
    }
  });
});
