import { describe, expect, it } from "vitest";
import { createDefaultDatabase } from "../../data/defaults";
import type {
  Database,
  Employee,
  HalfDayConfig,
  OperationMode,
  ServiceType,
  Shift,
} from "../../types";
import {
  calculateDailyAmplitudeHours,
  calculateEffectiveDurationHours,
  getWeekDates,
  parseISODate,
  resolveShiftBreakMinutes,
} from "../../utils/time";
import { getEmployeeSlotBlockReason } from "../absences";
import { autoPlanWeek, fillGapsWithExtras } from "../scheduler";

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MODES: OperationMode[] = ["COUPURE", "CONTINU", "MIXTE"];
const SERVICES: ServiceType[] = ["MIDI", "SOIR"];
const MONDAY = parseISODate("2026-12-28");
const WEEK_DATES = getWeekDates(MONDAY);

interface Scenario {
  db: Database;
  services: ServiceType[];
  getCfg: (dayOfWeek: number, service: ServiceType) => HalfDayConfig;
}

function buildScenario(seed: number): Scenario {
  const rnd = mulberry32(seed);
  const int = (min: number, max: number): number =>
    min + Math.floor(rnd() * (max - min + 1));
  const base = createDefaultDatabase();
  const roles = Array.from({ length: int(2, 3) }, (_, i) => ({
    id: `r${i}`,
    name: `Role ${i}`,
    department: i === 0 ? ("SALLE" as const) : ("CUISINE" as const),
    color: "#888888",
    sortOrder: i + 1,
  }));
  const employees: Employee[] = Array.from({ length: int(5, 14) }, (_, i) => {
    const isContract = rnd() < 0.65;
    return {
      id: `e${i}`,
      firstName: `F${i}`,
      lastName: `L${i}`,
      status: isContract ? "CONTRACT" : "EXTRA",
      weeklyContractHours: isContract ? [24, 30, 35, 39][int(0, 3)] : null,
      maxHoursPerDay: [8, 10, 11][int(0, 2)],
      maxHoursPerWeek: [40, 44, 48][int(0, 2)],
      skills: roles
        .slice(0, int(1, roles.length))
        .map((r, idx) => ({ roleId: r.id, priority: idx + 1 })),
      active: rnd() < 0.95,
    };
  });
  const absences = employees
    .filter(() => rnd() < 0.2)
    .map((e, i) => {
      const d = WEEK_DATES[int(0, 6)].iso;
      return {
        id: `a${i}`,
        employeeId: e.id,
        type: "MALADIE" as const,
        startDate: d,
        endDate: d,
      };
    });
  const closedDay = rnd() < 0.5 ? int(0, 6) : -1;
  const headcount: Record<string, number> = {};
  for (const r of roles) headcount[r.id] = int(1, 3);
  const getCfg = (dayOfWeek: number, service: ServiceType): HalfDayConfig => ({
    dayOfWeek,
    service,
    isOpen: dayOfWeek !== closedDay && !(service === "MIDI" && dayOfWeek === 5),
    startTime: service === "MIDI" ? "11:30" : "18:30",
    endTime: service === "MIDI" ? "15:00" : "23:00",
    requiredHeadcount: headcount,
  });
  const operationMode = MODES[int(0, 2)];
  const db: Database = {
    ...base,
    settings: {
      ...base.settings,
      operationMode,
      enableDailyRestRule: rnd() < 0.7,
      minDailyRestHours: 11,
      minWeeklyRestDays: int(1, 2),
      requireConsecutiveRestDays: rnd() < 0.6,
    },
    roles,
    employees,
    shifts: [],
    absences,
  };
  return {
    db,
    services: operationMode === "CONTINU" ? ["MIDI"] : SERVICES,
    getCfg,
  };
}

function assertInvariants(scenario: Scenario, shifts: Shift[]): void {
  const { db } = scenario;
  const worked = shifts.filter((s) => s.status === "WORKED");
  const seen = new Set<string>();
  const weekly = new Map<string, number>();
  const daily = new Map<string, number>();
  for (const s of worked) {
    const slot = `${s.employeeId}|${s.date}|${s.service}`;
    expect(seen.has(slot), `double booking ${slot}`).toBe(false);
    seen.add(slot);

    const emp = db.employees.find((e) => e.id === s.employeeId);
    expect(emp, `unknown employee ${s.employeeId}`).toBeDefined();
    expect(emp?.skills.some((sk) => sk.roleId === s.roleId)).toBe(true);

    const dObj = WEEK_DATES.find((d) => d.iso === s.date);
    expect(dObj).toBeDefined();
    const block = getEmployeeSlotBlockReason(
      db.absences,
      s.employeeId,
      s.date,
      dObj?.dayOfWeek ?? 0,
      emp?.fixedSchedule,
      s.service,
    );
    expect(block, `shift planned during absence ${slot}`).toBeNull();

    const breakMinutes = resolveShiftBreakMinutes(
      s.breakMinutes,
      db.settings.enableMealBreak,
      db.settings.defaultBreakMinutes,
    );
    const dur = calculateEffectiveDurationHours(
      s.startTime,
      s.endTime,
      breakMinutes,
    );
    weekly.set(s.employeeId, (weekly.get(s.employeeId) ?? 0) + dur);
    const dayKey = `${s.employeeId}|${s.date}`;
    daily.set(dayKey, (daily.get(dayKey) ?? 0) + dur);
  }
  for (const [empId, hours] of weekly) {
    const emp = db.employees.find((e) => e.id === empId);
    expect(hours).toBeLessThanOrEqual(emp?.maxHoursPerWeek ?? 0);
  }
  for (const [key, hours] of daily) {
    const [empId, dateIso] = key.split("|");
    const emp = db.employees.find((e) => e.id === empId);
    expect(hours).toBeLessThanOrEqual(emp?.maxHoursPerDay ?? 0);
    if (db.settings.enableDailyAmplitudeRule) {
      const dayShifts = worked.filter(
        (s) => s.employeeId === empId && s.date === dateIso,
      );
      expect(calculateDailyAmplitudeHours(dayShifts)).toBeLessThanOrEqual(
        db.settings.maxDailyAmplitudeHours,
      );
    }
  }
  if (db.settings.enableDailyRestRule) {
    for (const soir of worked.filter((s) => s.service === "SOIR")) {
      const idx = WEEK_DATES.findIndex((d) => d.iso === soir.date);
      const next = WEEK_DATES[idx + 1];
      if (!next) continue;
      const midi = worked.find(
        (s) =>
          s.employeeId === soir.employeeId &&
          s.date === next.iso &&
          s.service === "MIDI",
      );
      if (!midi) continue;
      const restMinutes =
        (Number(midi.startTime.slice(0, 2)) + 24) * 60 +
        Number(midi.startTime.slice(3)) -
        (Number(soir.endTime.slice(0, 2)) * 60 + Number(soir.endTime.slice(3)));
      expect(restMinutes).toBeGreaterThanOrEqual(
        db.settings.minDailyRestHours * 60,
      );
    }
  }
}

describe("autoPlanWeek / fillGapsWithExtras invariants (seeded scenarios)", () => {
  for (let seed = 1; seed <= 60; seed++) {
    it(`seed ${seed}`, () => {
      const scenario = buildScenario(seed);
      const { db, services, getCfg } = scenario;
      const planned = autoPlanWeek(db, MONDAY, WEEK_DATES, services, getCfg);
      assertInvariants(scenario, planned);

      const filled = fillGapsWithExtras(
        { ...db, shifts: planned },
        MONDAY,
        WEEK_DATES,
        services,
        getCfg,
      );
      assertInvariants(scenario, filled.shifts);
    });
  }

  it("produces a non-trivial plan", () => {
    const { db, services, getCfg } = buildScenario(7);
    const planned = autoPlanWeek(db, MONDAY, WEEK_DATES, services, getCfg);
    expect(planned.filter((s) => s.status === "WORKED").length).toBeGreaterThan(
      5,
    );
  });
});
