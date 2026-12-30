import { describe, expect, it } from "vitest";
import type { Employee, Role, RolesMap } from "../../types";
import {
  filterAndSortEmployees,
  formatSignedHours,
  getContractDelta,
  getEmployeePrimaryRole,
  getPeriodContractHours,
  isEmployeeManager,
  type FilterAndSortOptions,
} from "../team/teamHelpers";

const ROLES: Record<string, Role> = {
  chef: {
    id: "chef",
    name: "Chef de cuisine",
    department: "CUISINE",
    color: "#ef4444",
    sortOrder: 1,
    isManager: true,
  },
  cook: {
    id: "cook",
    name: "Cuisinier",
    department: "CUISINE",
    color: "#f97316",
    sortOrder: 2,
  },
  manager: {
    id: "manager",
    name: "Responsable salle",
    department: "SALLE",
    color: "#6366f1",
    sortOrder: 3,
    isManager: true,
  },
  server: {
    id: "server",
    name: "Serveur",
    department: "SALLE",
    color: "#10b981",
    sortOrder: 4,
  },
};

const ROLES_MAP: RolesMap = ROLES;

const EMPLOYEES: Employee[] = [
  {
    id: "e1",
    firstName: "Claire",
    lastName: "Dupont",
    status: "CONTRACT",
    weeklyContractHours: 35,
    maxHoursPerDay: 10,
    maxHoursPerWeek: 44,
    skills: [
      { roleId: "server", priority: 2 },
      { roleId: "manager", priority: 1 },
    ],
    active: true,
  },
  {
    id: "e2",
    firstName: "Arthur",
    lastName: "Bernard",
    status: "CONTRACT",
    weeklyContractHours: 39,
    maxHoursPerDay: 10,
    maxHoursPerWeek: 48,
    skills: [{ roleId: "cook", priority: 1 }],
    active: true,
  },
  {
    id: "e3",
    firstName: "Benoit",
    lastName: "Martin",
    status: "EXTRA",
    weeklyContractHours: null,
    maxHoursPerDay: 8,
    maxHoursPerWeek: 24,
    skills: [
      { roleId: "chef", priority: 1 },
      { roleId: "cook", priority: 2 },
    ],
    active: true,
  },
  {
    id: "e4",
    firstName: "Zoe",
    lastName: "Leroy",
    status: "CONTRACT",
    weeklyContractHours: 24,
    maxHoursPerDay: 8,
    maxHoursPerWeek: 30,
    skills: [{ roleId: "server", priority: 1 }],
    active: true,
  },
  {
    id: "e5",
    firstName: "Dorian",
    lastName: "SansRole",
    status: "EXTRA",
    weeklyContractHours: null,
    maxHoursPerDay: 8,
    maxHoursPerWeek: 20,
    skills: [],
    active: true,
  },
];

const HOURS: Record<string, number> = {
  e1: 38.5, // delta +3.5
  e2: 35, // delta -4
  e3: 12, // extra -> null
  e4: 24, // delta 0
  e5: 6, // extra -> null
};

function makeOptions(
  overrides: Partial<FilterAndSortOptions> = {},
): FilterAndSortOptions {
  return {
    filter: "ALL",
    category: "ALL",
    roleFilter: "ALL",
    search: "",
    sortBy: "name",
    rolesMap: ROLES_MAP,
    employeeHours: HOURS,
    ...overrides,
  };
}

describe("teamHelpers", () => {
  describe("getEmployeePrimaryRole", () => {
    it("returns the role with the lowest priority number regardless of array order", () => {
      expect(getEmployeePrimaryRole(EMPLOYEES[0], ROLES_MAP)).toEqual(
        ROLES.manager,
      );
    });

    it("returns undefined when the employee has no skills or an unknown roleId", () => {
      expect(getEmployeePrimaryRole(EMPLOYEES[4], ROLES_MAP)).toBeUndefined();
      const ghost: Employee = {
        ...EMPLOYEES[4],
        skills: [{ roleId: "unknown", priority: 1 }],
      };
      expect(getEmployeePrimaryRole(ghost, ROLES_MAP)).toBeUndefined();
    });
  });

  describe("isEmployeeManager", () => {
    it("returns true when any skill maps to a manager role", () => {
      expect(isEmployeeManager(EMPLOYEES[0], ROLES_MAP)).toBe(true);
      expect(isEmployeeManager(EMPLOYEES[2], ROLES_MAP)).toBe(true);
    });

    it("returns false when no skill maps to a manager role", () => {
      expect(isEmployeeManager(EMPLOYEES[1], ROLES_MAP)).toBe(false);
      expect(isEmployeeManager(EMPLOYEES[4], ROLES_MAP)).toBe(false);
    });
  });

  describe("getPeriodContractHours", () => {
    it("scales weekly contract hours by weekFactor rounded to 1 decimal", () => {
      expect(getPeriodContractHours(EMPLOYEES[0])).toBe(35);
      // 31-day month: 39 * (31 / 7) = 172.714... -> 172.7
      expect(getPeriodContractHours(EMPLOYEES[1], 31 / 7)).toBe(172.7);
      // 31-day month: 35 * (31 / 7) = 155
      expect(getPeriodContractHours(EMPLOYEES[0], 31 / 7)).toBe(155);
      // Single day: 35 * (1 / 7) = 5
      expect(getPeriodContractHours(EMPLOYEES[0], 1 / 7)).toBe(5);
    });

    it("returns null for extras or contracts without weeklyContractHours", () => {
      expect(getPeriodContractHours(EMPLOYEES[2], 31 / 7)).toBeNull();
      expect(
        getPeriodContractHours({ ...EMPLOYEES[0], weeklyContractHours: 0 }, 4),
      ).toBeNull();
    });
  });

  describe("getContractDelta", () => {
    it("computes rounded difference between planned and contract hours", () => {
      expect(getContractDelta(EMPLOYEES[0], 38.5)).toBe(3.5);
      expect(getContractDelta(EMPLOYEES[1], 35)).toBe(-4);
      expect(getContractDelta(EMPLOYEES[3], 24)).toBe(0);
      expect(getContractDelta(EMPLOYEES[0], 35.336)).toBe(0.34);
    });

    it("computes delta against monthly scaled contract hours when weekFactor is provided", () => {
      // 31-day month: 39h/week -> 172.7h/month; 175.5 - 172.7 = +2.8
      expect(getContractDelta(EMPLOYEES[1], 175.5, 31 / 7)).toBe(2.8);
      // 31-day month: 35h/week -> 155h/month; 4.5 - 155 = -150.5
      expect(getContractDelta(EMPLOYEES[0], 4.5, 31 / 7)).toBe(-150.5);
    });

    it("returns null for extras or contracts without weeklyContractHours", () => {
      expect(getContractDelta(EMPLOYEES[2], 12)).toBeNull();
      const zeroContract: Employee = {
        ...EMPLOYEES[0],
        weeklyContractHours: 0,
      };
      expect(getContractDelta(zeroContract, 10)).toBeNull();
      const nullContract: Employee = {
        ...EMPLOYEES[0],
        weeklyContractHours: null,
      };
      expect(getContractDelta(nullContract, 10)).toBeNull();
    });
  });

  describe("formatSignedHours", () => {
    it("formats positive, negative, and zero deltas", () => {
      expect(formatSignedHours(3.5)).toBe("+3,5h");
      expect(formatSignedHours(-4)).toBe("-4h");
      expect(formatSignedHours(-1.25)).toBe("-1,3h");
      expect(formatSignedHours(0)).toBe("0h");
    });
  });

  describe("filterAndSortEmployees", () => {
    it("filters by search query (case-insensitive, trimmed, full name)", () => {
      const byFirst = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ search: "  claire " }),
      );
      expect(byFirst.map((e) => e.id)).toEqual(["e1"]);

      const byFull = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ search: "arthur bern" }),
      );
      expect(byFull.map((e) => e.id)).toEqual(["e2"]);
    });

    it("filters by employment status", () => {
      const contracts = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ filter: "CONTRACT" }),
      );
      expect(contracts.map((e) => e.id)).toEqual(["e2", "e1", "e4"]);

      const extras = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ filter: "EXTRA" }),
      );
      expect(extras.map((e) => e.id)).toEqual(["e3", "e5"]);
    });

    it("filters by category (SALLE, CUISINE, MANAGERS)", () => {
      const salle = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ category: "SALLE" }),
      );
      // e5 has no primary role -> defaults to SALLE
      expect(salle.map((e) => e.id)).toEqual(["e1", "e5", "e4"]);

      const cuisine = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ category: "CUISINE" }),
      );
      expect(cuisine.map((e) => e.id)).toEqual(["e2", "e3"]);

      const managers = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ category: "MANAGERS" }),
      );
      expect(managers.map((e) => e.id)).toEqual(["e3", "e1"]);
    });

    it("filters by role across all employee skills (not only primary)", () => {
      const servers = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ roleFilter: "server" }),
      );
      expect(servers.map((e) => e.id)).toEqual(["e1", "e4"]);

      const cooks = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ roleFilter: "cook" }),
      );
      expect(cooks.map((e) => e.id)).toEqual(["e2", "e3"]);
    });

    it("sorts by name (A -> Z)", () => {
      const res = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ sortBy: "name" }),
      );
      expect(res.map((e) => e.id)).toEqual(["e2", "e3", "e1", "e5", "e4"]);
    });

    it("sorts by primary role name", () => {
      const res = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ sortBy: "role" }),
      );
      // "" (e5) < "Chef de cuisine" (e3) < "Cuisinier" (e2) < "Responsable salle" (e1) < "Serveur" (e4)
      expect(res.map((e) => e.id)).toEqual(["e5", "e3", "e2", "e1", "e4"]);
    });

    it("sorts by sector then firstName", () => {
      const res = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ sortBy: "sector" }),
      );
      // CUISINE: Arthur (e2), Benoit (e3) | SALLE: Claire (e1), Dorian (e5), Zoe (e4)
      expect(res.map((e) => e.id)).toEqual(["e2", "e3", "e1", "e5", "e4"]);
    });

    it("sorts by planned hours descending", () => {
      const res = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ sortBy: "hours" }),
      );
      expect(res.map((e) => e.id)).toEqual(["e1", "e2", "e4", "e3", "e5"]);
    });

    it("sorts by contract delta ascending with extras placed at the end", () => {
      const res = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({ sortBy: "delta" }),
      );
      // e2 (-4), e4 (0), e1 (+3.5), then extras e3 & e5 (Infinity)
      expect(res.slice(0, 3).map((e) => e.id)).toEqual(["e2", "e4", "e1"]);
      expect(
        res
          .slice(3)
          .map((e) => e.id)
          .sort(),
      ).toEqual(["e3", "e5"]);
    });

    it("sorts by contract delta using weekFactor for monthly views", () => {
      const monthlyHours: Record<string, number> = {
        e1: 160, // 35 * 31/7 = 155 -> +5
        e2: 170, // 39 * 31/7 = 172.7 -> -2.7
        e3: 80, // extra -> null
        e4: 110, // 24 * 31/7 = 106.3 -> +3.7
        e5: 40, // extra -> null
      };
      const res = filterAndSortEmployees(
        EMPLOYEES,
        makeOptions({
          sortBy: "delta",
          employeeHours: monthlyHours,
          weekFactor: 31 / 7,
        }),
      );
      expect(res.slice(0, 3).map((e) => e.id)).toEqual(["e2", "e4", "e1"]);
    });

    it("does not mutate the input employees array", () => {
      const snapshot = EMPLOYEES.map((e) => e.id);
      filterAndSortEmployees(EMPLOYEES, makeOptions({ sortBy: "hours" }));
      expect(EMPLOYEES.map((e) => e.id)).toEqual(snapshot);
    });
  });
});
