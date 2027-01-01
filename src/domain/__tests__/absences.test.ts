import { describe, expect, it } from "vitest";
import {
  getEmployeeSlotBlockReason,
  isEmployeeBlockedOnSlot,
  validateShiftDrop,
} from "../absences";
import type { Absence, Employee, Shift } from "../../types";

const baseEmployee: Employee = {
  id: "emp_1",
  firstName: "Alice",
  lastName: "Martin",
  status: "CONTRACT",
  weeklyContractHours: 35,
  maxHoursPerDay: 10,
  maxHoursPerWeek: 44,
  skills: [{ roleId: "serveur", priority: 1 }],
  active: true,
};

const otherEmployeeNoSkill: Employee = {
  ...baseEmployee,
  id: "emp_2",
  firstName: "Bob",
  skills: [{ roleId: "cuisine", priority: 1 }],
};

const baseShift: Shift = {
  id: "sh_1",
  weekKey: "2026-12-28",
  date: "2026-12-28",
  service: "MIDI",
  employeeId: "emp_1",
  roleId: "serveur",
  department: "SALLE",
  startTime: "11:00",
  endTime: "15:00",
  status: "WORKED",
};

const absences: Absence[] = [
  {
    id: "abs_1",
    employeeId: "emp_1",
    type: "CONGE_PAYE",
    startDate: "2026-12-29",
    endDate: "2026-12-31",
    note: "Vacances hiver",
  },
];

describe("absences domain helpers", () => {
  it("detects date-range absences inclusively", () => {
    expect(isEmployeeBlockedOnSlot(absences, "emp_1", "2026-12-29", 1)).toBe(
      true,
    );
    expect(
      getEmployeeSlotBlockReason(absences, "emp_1", "2026-12-31", 3)?.kind,
    ).toBe("ABSENCE");
    expect(isEmployeeBlockedOnSlot(absences, "emp_1", "2027-01-01", 4)).toBe(
      false,
    );
  });

  it("detects fixed rest slots from fixedSchedule", () => {
    const fixedSchedule = {
      autoApplyOnAutoSchedule: false,
      shifts: [
        {
          dayOfWeek: 0,
          service: "MIDI" as const,
          roleId: "serveur",
          department: "SALLE" as const,
          startTime: "11:00",
          endTime: "15:00",
          status: "REST" as const,
        },
        {
          dayOfWeek: 0,
          service: "SOIR" as const,
          roleId: "serveur",
          department: "SALLE" as const,
          startTime: "18:00",
          endTime: "22:00",
          status: "REST" as const,
        },
      ],
    };
    const block = getEmployeeSlotBlockReason(
      [],
      "emp_1",
      "2026-12-28",
      0,
      fixedSchedule,
      "MIDI",
    );
    expect(block?.kind).toBe("FIXED_REST");
    expect(
      isEmployeeBlockedOnSlot(
        [],
        "emp_1",
        "2026-12-29",
        1,
        fixedSchedule,
        "MIDI",
      ),
    ).toBe(false);
  });

  it("strictly blocks drag & drop when employee is absent", () => {
    const res = validateShiftDrop({
      shift: baseShift,
      targetEmployee: baseEmployee,
      targetDateIso: "2026-12-29",
      targetDayOfWeek: 1,
      targetService: "MIDI",
      isSlotOpen: true,
      isCopy: false,
      allShifts: [baseShift],
      absences,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain("indisponible");
  });

  it("strictly blocks drag & drop when employee has a fixed rest slot", () => {
    const res = validateShiftDrop({
      shift: baseShift,
      targetEmployee: {
        ...baseEmployee,
        fixedSchedule: {
          autoApplyOnAutoSchedule: false,
          shifts: [
            {
              dayOfWeek: 4,
              service: "MIDI",
              roleId: "serveur",
              department: "SALLE",
              startTime: "11:00",
              endTime: "15:00",
              status: "REST",
            },
          ],
        },
      },
      targetDateIso: "2027-01-01",
      targetDayOfWeek: 4,
      targetService: "MIDI",
      isSlotOpen: true,
      isCopy: false,
      allShifts: [baseShift],
      absences: [],
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain("Repos fixe");
  });

  it("strictly blocks drag & drop when employee lacks required role", () => {
    const res = validateShiftDrop({
      shift: baseShift,
      targetEmployee: otherEmployeeNoSkill,
      targetDateIso: "2026-12-28",
      targetDayOfWeek: 0,
      targetService: "SOIR",
      isSlotOpen: true,
      isCopy: false,
      allShifts: [baseShift],
      absences: [],
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain("poste requis");
  });

  it("blocks duplicate shift on same target slot", () => {
    const existing: Shift = {
      ...baseShift,
      id: "sh_2",
      date: "2027-01-01",
      service: "MIDI",
    };
    const res = validateShiftDrop({
      shift: baseShift,
      targetEmployee: baseEmployee,
      targetDateIso: "2027-01-01",
      targetDayOfWeek: 4,
      targetService: "MIDI",
      isSlotOpen: true,
      isCopy: false,
      allShifts: [baseShift, existing],
      absences: [],
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain("déjà un créneau");
  });

  it("allows valid move onto free open slot with matching role", () => {
    const res = validateShiftDrop({
      shift: baseShift,
      targetEmployee: baseEmployee,
      targetDateIso: "2027-01-01",
      targetDayOfWeek: 4,
      targetService: "MIDI",
      isSlotOpen: true,
      isCopy: false,
      allShifts: [baseShift],
      absences,
    });
    expect(res.allowed).toBe(true);
  });
});
