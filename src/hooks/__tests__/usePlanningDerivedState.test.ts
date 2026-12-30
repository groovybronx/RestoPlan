import { describe, expect, it } from "vitest";
import type { Employee, HalfDayConfig, Role } from "../../types";
import { getMondayOfWeek, getWeekDates } from "../../utils/time";
import {
  buildRolesMap,
  createSlotShiftInput,
  formatPeriodLabel,
  getClosedDayIndices,
  partitionActiveEmployeesByDepartment,
} from "../usePlanningDerivedState";

const ROLES: Role[] = [
  {
    id: "role_srv",
    name: "Serveur",
    department: "SALLE",
    color: "#3b82f6",
    sortOrder: 1,
  },
  {
    id: "role_chef",
    name: "Chef",
    department: "CUISINE",
    color: "#ef4444",
    sortOrder: 2,
  },
];

function makeEmployee(overrides: Partial<Employee>): Employee {
  return {
    id: "emp_1",
    firstName: "Alice",
    lastName: "Martin",
    status: "CONTRACT",
    weeklyContractHours: 35,
    maxHoursPerDay: 10,
    maxHoursPerWeek: 48,
    skills: [{ roleId: "role_srv", priority: 1 }],
    active: true,
    ...overrides,
  };
}

describe("usePlanningDerivedState pure helpers", () => {
  it("builds a lookup map indexed by role id", () => {
    const map = buildRolesMap(ROLES);
    expect(map.role_srv?.name).toBe("Serveur");
    expect(map.role_chef?.department).toBe("CUISINE");
  });

  it("partitions active employees by primary skill department and sorts CONTRACT before EXTRA", () => {
    const rolesMap = buildRolesMap(ROLES);
    const employees: Employee[] = [
      makeEmployee({
        id: "e_extra_salle",
        firstName: "Zoe",
        lastName: "Alpha",
        status: "EXTRA",
        skills: [{ roleId: "role_srv", priority: 1 }],
      }),
      makeEmployee({
        id: "e_contract_salle",
        firstName: "Bruno",
        lastName: "Durand",
        status: "CONTRACT",
        skills: [
          { roleId: "role_chef", priority: 2 },
          { roleId: "role_srv", priority: 1 },
        ],
      }),
      makeEmployee({
        id: "e_cuisine",
        firstName: "Claire",
        lastName: "Petit",
        status: "CONTRACT",
        skills: [{ roleId: "role_chef", priority: 1 }],
      }),
      makeEmployee({
        id: "e_inactive",
        firstName: "David",
        lastName: "Old",
        active: false,
        skills: [{ roleId: "role_chef", priority: 1 }],
      }),
    ];

    const { salleEmployees, cuisineEmployees } =
      partitionActiveEmployeesByDepartment(employees, rolesMap);

    expect(salleEmployees.map((e) => e.id)).toEqual([
      "e_contract_salle",
      "e_extra_salle",
    ]);
    expect(cuisineEmployees.map((e) => e.id)).toEqual(["e_cuisine"]);
  });

  it("identifies closed day indices where no active service is open", () => {
    const getHalfDayConfig = (
      dayOfWeek: number,
      service: "MIDI" | "SOIR",
    ): HalfDayConfig => ({
      dayOfWeek,
      service,
      isOpen: dayOfWeek !== 0 && !(dayOfWeek === 6 && service === "SOIR"),
      startTime: service === "MIDI" ? "11:00" : "18:00",
      endTime: service === "MIDI" ? "15:00" : "23:00",
      requiredHeadcount: {},
    });

    expect(getClosedDayIndices(["MIDI", "SOIR"], getHalfDayConfig)).toEqual([
      0,
    ]);
    expect(getClosedDayIndices(["SOIR"], getHalfDayConfig)).toEqual([0, 6]);
  });

  it("creates a worked shift payload with schedule config times and extra flag", () => {
    const rolesMap = buildRolesMap(ROLES);
    const employees: Employee[] = [
      makeEmployee({ id: "ext_1", status: "EXTRA" }),
      makeEmployee({ id: "emp_1", status: "CONTRACT" }),
    ];
    const getHalfDayConfig = (
      dayOfWeek: number,
      service: "MIDI" | "SOIR",
    ): HalfDayConfig => ({
      dayOfWeek,
      service,
      isOpen: true,
      startTime: "18:30",
      endTime: "23:15",
      requiredHeadcount: {},
    });

    const extraShift = createSlotShiftInput({
      roleId: "role_chef",
      dateIso: "2026-05-04",
      service: "SOIR",
      employeeId: "ext_1",
      employees,
      rolesMap,
      getHalfDayConfig,
    });

    expect(extraShift).toEqual({
      employeeId: "ext_1",
      date: "2026-05-04",
      service: "SOIR",
      roleId: "role_chef",
      department: "CUISINE",
      startTime: "18:30",
      endTime: "23:15",
      status: "WORKED",
      isAutoFilledExtra: true,
    });

    const contractShift = createSlotShiftInput({
      roleId: "unknown_role",
      dateIso: "2026-05-04",
      service: "SOIR",
      employeeId: "emp_1",
      employees,
      rolesMap,
      getHalfDayConfig,
    });

    expect(contractShift.department).toBe("SALLE");
    expect(contractShift.isAutoFilledExtra).toBe(false);
  });

  it("formats day, week, and month period labels in French", () => {
    const date = new Date(2026, 4, 6); // Wednesday 6 May 2026
    const weekDates = getWeekDates(getMondayOfWeek(date));

    expect(formatPeriodLabel("DAY", date, weekDates)).toContain("2026");
    expect(formatPeriodLabel("WEEK", date, weekDates)).toContain(" - ");
    expect(formatPeriodLabel("MONTH", date, weekDates).toLowerCase()).toContain(
      "mai",
    );
  });
});
