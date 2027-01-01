import { describe, expect, it } from "vitest";
import { createDefaultDatabase, createEmptyDatabase } from "../defaults";

describe("default database integrity", () => {
  it("createEmptyDatabase returns valid empty operational collections", () => {
    const db = createEmptyDatabase();
    expect(db.roles.length).toBeGreaterThan(0);
    expect(db.employees).toEqual([]);
    expect(db.shifts).toEqual([]);
    expect(db.absences).toEqual([]);
    expect(db.settings.scheduleConfig.length).toBeGreaterThan(0);
  });

  it("createDefaultDatabase has consistent role, skill, shift, and absence references", () => {
    const db = createDefaultDatabase();
    const roleIds = new Set(db.roles.map((r) => r.id));
    const employeeIds = new Set(db.employees.map((e) => e.id));

    expect(roleIds.size).toBe(db.roles.length);
    expect(employeeIds.size).toBe(db.employees.length);

    for (const emp of db.employees) {
      expect(emp.skills.length).toBeGreaterThan(0);
      for (const skill of emp.skills) {
        expect(roleIds.has(skill.roleId)).toBe(true);
      }
    }

    for (const shift of db.shifts) {
      expect(roleIds.has(shift.roleId)).toBe(true);
      expect(employeeIds.has(shift.employeeId)).toBe(true);
    }

    for (const absence of db.absences) {
      expect(employeeIds.has(absence.employeeId)).toBe(true);
    }
  });
});
