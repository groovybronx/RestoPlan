import { describe, expect, it } from "vitest";
import { DEFAULT_ROLES, DEFAULT_SETTINGS } from "../../data/defaults";
import type { Employee, Role } from "../../types";
import {
  buildOnboardingDatabase,
  createInitialOnboardingSettings,
  hasEmployeesWithoutValidRole,
  reconcileEmployeesAfterRoleRemoval,
} from "../onboarding/onboardingHelpers";

const makeEmployee = (id: string, roleIds: string[]): Employee => ({
  id,
  firstName: "Alex",
  lastName: "Martin",
  status: "CONTRACT",
  weeklyContractHours: 35,
  maxHoursPerDay: 10,
  maxHoursPerWeek: 44,
  skills: roleIds.map((roleId, idx) => ({ roleId, priority: idx + 1 })),
  active: true,
});

describe("onboardingHelpers", () => {
  describe("createInitialOnboardingSettings", () => {
    it("returns default onboarding settings aligned with DEFAULT_SETTINGS", () => {
      const draft = createInitialOnboardingSettings();

      expect(draft).toEqual({
        restaurantName: "",
        operationMode: "COUPURE",
        defaultMidiStart: DEFAULT_SETTINGS.defaultMidiStart,
        defaultMidiEnd: DEFAULT_SETTINGS.defaultMidiEnd,
        defaultSoirStart: DEFAULT_SETTINGS.defaultSoirStart,
        defaultSoirEnd: DEFAULT_SETTINGS.defaultSoirEnd,
        enableDailyRestRule: true,
        minDailyRestHours: DEFAULT_SETTINGS.minDailyRestHours,
        enableDailyAmplitudeRule: DEFAULT_SETTINGS.enableDailyAmplitudeRule,
        maxDailyAmplitudeHours: DEFAULT_SETTINGS.maxDailyAmplitudeHours,
        enableMealBreak: DEFAULT_SETTINGS.enableMealBreak,
        defaultBreakMinutes: DEFAULT_SETTINGS.defaultBreakMinutes,
        minWeeklyRestDays: DEFAULT_SETTINGS.minWeeklyRestDays,
        requireConsecutiveRestDays: false,
      });
    });
  });

  describe("reconcileEmployeesAfterRoleRemoval", () => {
    it("removes only the specified role from employee skills without mutating inputs", () => {
      const employees = [
        makeEmployee("emp-1", ["barman", "runner"]),
        makeEmployee("emp-2", ["barman"]),
        makeEmployee("emp-3", ["chef"]),
      ];

      const updated = reconcileEmployeesAfterRoleRemoval(employees, "barman");

      expect(updated[0].skills).toEqual([{ roleId: "runner", priority: 2 }]);
      expect(updated[1].skills).toEqual([]);
      expect(updated[2].skills).toEqual([{ roleId: "chef", priority: 1 }]);
      expect(employees[0].skills).toHaveLength(2);
    });
  });

  describe("hasEmployeesWithoutValidRole", () => {
    const roles: Role[] = DEFAULT_ROLES.slice(0, 2); // manager, barman

    it("returns false when there are no employees", () => {
      expect(hasEmployeesWithoutValidRole([], roles)).toBe(false);
    });

    it("returns false when every employee has at least one available role", () => {
      const employees = [
        makeEmployee("emp-1", ["manager"]),
        makeEmployee("emp-2", ["removed_role", "barman"]),
      ];
      expect(hasEmployeesWithoutValidRole(employees, roles)).toBe(false);
    });

    it("returns true when an employee has no skills", () => {
      const employees = [makeEmployee("emp-1", [])];
      expect(hasEmployeesWithoutValidRole(employees, roles)).toBe(true);
    });

    it("returns true when an employee only has skills for unavailable roles", () => {
      const employees = [makeEmployee("emp-1", ["chef"])];
      expect(hasEmployeesWithoutValidRole(employees, roles)).toBe(true);
    });
  });

  describe("buildOnboardingDatabase", () => {
    const roles: Role[] = [
      { ...DEFAULT_ROLES[0], sortOrder: 10 },
      { ...DEFAULT_ROLES[4], sortOrder: 99 },
    ];

    it("falls back to 'Mon Restaurant' when restaurantName is empty or whitespace", () => {
      const draft = {
        ...createInitialOnboardingSettings(),
        restaurantName: "   ",
      };
      const db = buildOnboardingDatabase(draft, roles, []);
      expect(db.settings.restaurantName).toBe("Mon Restaurant");
    });

    it("trims non-empty restaurantName", () => {
      const draft = {
        ...createInitialOnboardingSettings(),
        restaurantName: "  Le Bistrot du Port  ",
      };
      const db = buildOnboardingDatabase(draft, roles, []);
      expect(db.settings.restaurantName).toBe("Le Bistrot du Port");
    });

    it("clamps and rounds numeric rule values into valid bounds", () => {
      const lowDraft = {
        ...createInitialOnboardingSettings(),
        minDailyRestHours: -5,
        maxDailyAmplitudeHours: 0,
        defaultBreakMinutes: -12.7,
        minWeeklyRestDays: -2,
      };
      const lowDb = buildOnboardingDatabase(lowDraft, roles, []);
      expect(lowDb.settings.minDailyRestHours).toBe(0);
      expect(lowDb.settings.maxDailyAmplitudeHours).toBe(1);
      expect(lowDb.settings.defaultBreakMinutes).toBe(0);
      expect(lowDb.settings.minWeeklyRestDays).toBe(0);

      const highDraft = {
        ...createInitialOnboardingSettings(),
        defaultBreakMinutes: 32.6,
        minWeeklyRestDays: 7,
      };
      const highDb = buildOnboardingDatabase(highDraft, roles, []);
      expect(highDb.settings.defaultBreakMinutes).toBe(33);
      expect(highDb.settings.minWeeklyRestDays).toBe(3);
    });

    it("re-indexes role sortOrder sequentially starting at 1", () => {
      const draft = createInitialOnboardingSettings();
      const db = buildOnboardingDatabase(draft, roles, []);
      expect(
        db.roles.map((r) => ({ id: r.id, sortOrder: r.sortOrder })),
      ).toEqual([
        { id: roles[0].id, sortOrder: 1 },
        { id: roles[1].id, sortOrder: 2 },
      ]);
    });

    it("applies default MIDI/SOIR times and zeroes requiredHeadcount for available roles", () => {
      const draft = {
        ...createInitialOnboardingSettings(),
        defaultMidiStart: "11:00",
        defaultMidiEnd: "14:30",
        defaultSoirStart: "18:30",
        defaultSoirEnd: "23:00",
      };
      const db = buildOnboardingDatabase(draft, roles, []);

      expect(db.settings.scheduleConfig).toHaveLength(
        DEFAULT_SETTINGS.scheduleConfig.length,
      );
      for (const cfg of db.settings.scheduleConfig) {
        if (cfg.service === "MIDI") {
          expect(cfg.startTime).toBe("11:00");
          expect(cfg.endTime).toBe("14:30");
        } else {
          expect(cfg.startTime).toBe("18:30");
          expect(cfg.endTime).toBe("23:00");
        }
        expect(cfg.requiredHeadcount).toEqual({
          [roles[0].id]: 0,
          [roles[1].id]: 0,
        });
      }
    });

    it("reconciles employee skills against available roles", () => {
      const draft = createInitialOnboardingSettings();
      const employees = [
        makeEmployee("emp-1", [roles[0].id, "obsolete-role", roles[1].id]),
      ];
      const db = buildOnboardingDatabase(draft, roles, employees);

      expect(db.employees).toHaveLength(1);
      expect(db.employees[0].skills).toEqual([
        { roleId: roles[0].id, priority: 1 },
        { roleId: roles[1].id, priority: 3 },
      ]);
    });
  });
});
