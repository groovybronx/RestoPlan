import { describe, expect, it } from "vitest";
import { createDefaultDatabase } from "../../data/defaults";
import {
  applyFixedScheduleToShifts,
  captureEmployeeFixedSchedule,
  getFixedRestDaysFromSchedule,
  getFixedScheduleContradictions,
  previewFixedScheduleApplication,
} from "../fixedSchedule";
import type { Database, HalfDayConfig, ServiceType, Shift } from "../../types";
import { getWeekDates, parseISODate } from "../../utils/time";

function makeDb(): Database {
  const base = createDefaultDatabase();
  return {
    ...base,
    roles: [
      {
        id: "serveur",
        name: "Serveur",
        department: "SALLE",
        color: "#6366f1",
        sortOrder: 1,
      },
    ],
    employees: [
      {
        id: "emp_1",
        firstName: "Alice",
        lastName: "Martin",
        status: "CONTRACT",
        weeklyContractHours: 35,
        maxHoursPerDay: 10,
        maxHoursPerWeek: 44,
        skills: [{ roleId: "serveur", priority: 1 }],
        active: true,
        fixedSchedule: {
          autoApplyOnAutoSchedule: true,
          shifts: [
            {
              dayOfWeek: 0,
              service: "MIDI",
              roleId: "serveur",
              department: "SALLE",
              startTime: "11:00",
              endTime: "15:00",
              status: "WORKED",
            },
            {
              dayOfWeek: 1,
              service: "SOIR",
              roleId: "serveur",
              department: "SALLE",
              startTime: "18:00",
              endTime: "22:00",
              status: "REST",
            },
          ],
        },
      },
    ],
    shifts: [],
    absences: [],
  };
}

const openCfg = (dayOfWeek: number, service: ServiceType): HalfDayConfig => ({
  dayOfWeek,
  service,
  isOpen: true,
  startTime: service === "MIDI" ? "11:00" : "18:00",
  endTime: service === "MIDI" ? "15:00" : "22:00",
  requiredHeadcount: { serveur: 1 },
});

describe("fixedSchedule domain", () => {
  const monday = parseISODate("2026-12-28");
  const weekDates = getWeekDates(monday);
  const weekDateSet = new Set(weekDates.map((d) => d.iso));

  it("captures WORKED and REST shifts while ignoring CP/AM shifts", () => {
    const shifts: Shift[] = [
      {
        id: "s1",
        weekKey: "2026-12-28",
        date: "2026-12-28",
        service: "MIDI",
        employeeId: "emp_1",
        roleId: "serveur",
        department: "SALLE",
        startTime: "11:00",
        endTime: "15:00",
        status: "WORKED",
      },
      {
        id: "s2",
        weekKey: "2026-12-29",
        date: "2026-12-29",
        service: "SOIR",
        employeeId: "emp_1",
        roleId: "serveur",
        department: "SALLE",
        startTime: "18:00",
        endTime: "22:00",
        status: "REST",
      },
      {
        id: "s3",
        weekKey: "2026-12-30",
        date: "2026-12-30",
        service: "MIDI",
        employeeId: "emp_1",
        roleId: "serveur",
        department: "SALLE",
        startTime: "11:00",
        endTime: "15:00",
        status: "CP",
      },
    ];

    const captured = captureEmployeeFixedSchedule(
      shifts,
      weekDateSet,
      "emp_1",
      true,
    );
    expect(captured.autoApplyOnAutoSchedule).toBe(true);
    expect(captured.shifts).toHaveLength(2);
    expect(captured.shifts[0].status).toBe("WORKED");
    expect(captured.shifts[1].status).toBe("REST");
  });

  it("reports conflicts for absences, closed slots, and existing CP shifts without overwriting CP", () => {
    const db = makeDb();
    db.absences = [
      {
        id: "abs_1",
        employeeId: "emp_1",
        type: "CONGE_PAYE",
        startDate: "2026-12-28",
        endDate: "2026-12-28",
      },
    ];
    db.shifts = [
      {
        id: "cp_existing",
        weekKey: "2026-12-28",
        date: "2026-12-29",
        service: "SOIR",
        employeeId: "emp_1",
        roleId: "serveur",
        department: "SALLE",
        startTime: "18:00",
        endTime: "22:00",
        status: "CP",
      },
    ];

    const preview = previewFixedScheduleApplication({
      db,
      employeeIds: ["emp_1"],
      weekDates,
      activeMonday: monday,
      activeServices: ["MIDI", "SOIR"],
      getHalfDayConfig: openCfg,
      lockAppliedShifts: true,
    });

    expect(preview.toInsert).toHaveLength(0);
    expect(preview.replacedShiftIds).toHaveLength(0);
    expect(preview.conflicts.map((c) => c.reason)).toEqual([
      "ABSENCE",
      "EXISTING_NON_WORKED",
    ]);
  });

  it("applies fixed schedule shifts with isLocked and replaces existing WORKED shifts", () => {
    const db = makeDb();
    db.shifts = [
      {
        id: "old_worked",
        weekKey: "2026-12-28",
        date: "2026-12-28",
        service: "SOIR",
        employeeId: "emp_1",
        roleId: "serveur",
        department: "SALLE",
        startTime: "18:00",
        endTime: "22:00",
        status: "WORKED",
      },
    ];

    const preview = previewFixedScheduleApplication({
      db,
      employeeIds: ["emp_1"],
      weekDates,
      activeMonday: monday,
      activeServices: ["MIDI", "SOIR"],
      getHalfDayConfig: openCfg,
      lockAppliedShifts: true,
    });

    expect(preview.replacedShiftIds).toEqual(["old_worked"]);
    expect(preview.toInsert).toHaveLength(2);
    expect(preview.toInsert.every((s) => s.isLocked === true)).toBe(true);

    const updated = applyFixedScheduleToShifts(db.shifts, preview);
    expect(updated.find((s) => s.id === "old_worked")).toBeUndefined();
    expect(updated).toHaveLength(2);
  });

  it("detects missing roles and derives full-day rest days from schedule", () => {
    const db = makeDb();
    const emp = {
      ...db.employees[0],
      fixedSchedule: {
        autoApplyOnAutoSchedule: false,
        shifts: [
          {
            dayOfWeek: 0,
            service: "MIDI" as const,
            roleId: "deleted_role",
            department: "SALLE" as const,
            startTime: "11:00",
            endTime: "15:00",
            status: "WORKED" as const,
          },
          {
            dayOfWeek: 2,
            service: "MIDI" as const,
            roleId: "serveur",
            department: "SALLE" as const,
            startTime: "11:00",
            endTime: "15:00",
            status: "REST" as const,
          },
          {
            dayOfWeek: 2,
            service: "SOIR" as const,
            roleId: "serveur",
            department: "SALLE" as const,
            startTime: "18:00",
            endTime: "22:00",
            status: "REST" as const,
          },
        ],
      },
    };

    const contradictions = getFixedScheduleContradictions(emp, {});
    expect(contradictions.map((c) => c.reason)).toEqual(["MISSING_ROLE"]);
    expect(getFixedRestDaysFromSchedule(emp.fixedSchedule)).toEqual([2]);
  });
});
