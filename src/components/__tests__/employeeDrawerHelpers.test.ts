import { describe, expect, it } from "vitest";
import type {
  Employee,
  EmployeeDraft,
  EmployeeSkill,
  Role,
  RolesMap,
  Shift,
} from "../../types";
import {
  buildDraftFromEmployee,
  formatEmployeeScheduleText,
  moveEmployeeSkill,
  normalizeAbsenceDateRange,
  normalizeProfileDraftForSave,
  toggleEmployeeSkill,
} from "../employee-drawer/employeeDrawerHelpers";

const SAMPLE_ROLES: Role[] = [
  {
    id: "role-serveur",
    name: "Serveur",
    department: "SALLE",
    color: "#3b82f6",
    sortOrder: 1,
  },
  {
    id: "role-cuisinier",
    name: "Cuisinier",
    department: "CUISINE",
    color: "#ef4444",
    sortOrder: 2,
  },
  {
    id: "role-barman",
    name: "Barman",
    department: "SALLE",
    color: "#10b981",
    sortOrder: 3,
  },
];

const SAMPLE_ROLES_MAP: RolesMap = Object.fromEntries(
  SAMPLE_ROLES.map((r) => [r.id, r]),
);

const SAMPLE_EMPLOYEE: Employee = {
  id: "emp-1",
  firstName: "Camille",
  lastName: "Durand",
  status: "CONTRACT",
  weeklyContractHours: 35,
  maxHoursPerDay: 10,
  maxHoursPerWeek: 44,
  skills: [
    { roleId: "role-serveur", priority: 1 },
    { roleId: "role-barman", priority: 2 },
  ],
  fixedRestDays: [0, 1],
  active: true,
};

describe("buildDraftFromEmployee", () => {
  it("returns a default draft with the first role when neither employee nor initialDraft is provided", () => {
    const draft = buildDraftFromEmployee(undefined, undefined, SAMPLE_ROLES);

    expect(draft).toEqual({
      firstName: "",
      lastName: "",
      status: "CONTRACT",
      weeklyContractHours: 35,
      maxHoursPerDay: 10,
      maxHoursPerWeek: 48,
      skills: [{ roleId: "role-serveur", priority: 1 }],
      fixedRestDays: [],
    });
  });

  it("returns empty skills in default draft when roles array is empty", () => {
    const draft = buildDraftFromEmployee(undefined, undefined, []);

    expect(draft.skills).toEqual([]);
  });

  it("deep-copies employee skills and fixedRestDays so mutations do not affect the source", () => {
    const source: Employee = {
      ...SAMPLE_EMPLOYEE,
      skills: SAMPLE_EMPLOYEE.skills.map((s) => ({ ...s })),
      fixedRestDays: [2, 6],
    };

    const draft = buildDraftFromEmployee(source, undefined, SAMPLE_ROLES);
    draft.skills[0].priority = 99;
    draft.skills.push({ roleId: "role-cuisinier", priority: 3 });
    draft.fixedRestDays?.push(4);

    expect(source.skills).toEqual([
      { roleId: "role-serveur", priority: 1 },
      { roleId: "role-barman", priority: 2 },
    ]);
    expect(source.fixedRestDays).toEqual([2, 6]);
  });

  it("prefers initialDraft over employee and deep-copies its nested arrays", () => {
    const initialDraft: EmployeeDraft = {
      firstName: "Lucas",
      lastName: "Martin",
      status: "EXTRA",
      weeklyContractHours: null,
      maxHoursPerDay: 9,
      maxHoursPerWeek: 30,
      skills: [{ roleId: "role-cuisinier", priority: 1 }],
      fixedRestDays: [3],
    };

    const draft = buildDraftFromEmployee(
      SAMPLE_EMPLOYEE,
      initialDraft,
      SAMPLE_ROLES,
    );
    draft.skills[0].roleId = "mutated";
    draft.fixedRestDays?.push(5);

    expect(draft.firstName).toBe("Lucas");
    expect(initialDraft.skills).toEqual([
      { roleId: "role-cuisinier", priority: 1 },
    ]);
    expect(initialDraft.fixedRestDays).toEqual([3]);
  });
});

describe("toggleEmployeeSkill", () => {
  it("appends a new skill with the next sequential priority without mutating input", () => {
    const skills: EmployeeSkill[] = [{ roleId: "role-serveur", priority: 1 }];

    const next = toggleEmployeeSkill(skills, "role-barman");

    expect(next).toEqual([
      { roleId: "role-serveur", priority: 1 },
      { roleId: "role-barman", priority: 2 },
    ]);
    expect(skills).toEqual([{ roleId: "role-serveur", priority: 1 }]);
  });

  it("removes an existing skill and re-indexes remaining priorities starting at 1", () => {
    const skills: EmployeeSkill[] = [
      { roleId: "role-barman", priority: 3 },
      { roleId: "role-serveur", priority: 1 },
      { roleId: "role-cuisinier", priority: 2 },
    ];

    const next = toggleEmployeeSkill(skills, "role-cuisinier");

    expect(next).toEqual([
      { roleId: "role-serveur", priority: 1 },
      { roleId: "role-barman", priority: 2 },
    ]);
  });
});

describe("moveEmployeeSkill", () => {
  it("moves a skill up (-1) and re-indexes priorities", () => {
    const skills: EmployeeSkill[] = [
      { roleId: "role-serveur", priority: 1 },
      { roleId: "role-cuisinier", priority: 2 },
      { roleId: "role-barman", priority: 3 },
    ];

    const next = moveEmployeeSkill(skills, 2, -1);

    expect(next).toEqual([
      { roleId: "role-serveur", priority: 1 },
      { roleId: "role-barman", priority: 2 },
      { roleId: "role-cuisinier", priority: 3 },
    ]);
  });

  it("moves a skill down (+1) and re-indexes priorities", () => {
    const skills: EmployeeSkill[] = [
      { roleId: "role-serveur", priority: 1 },
      { roleId: "role-cuisinier", priority: 2 },
      { roleId: "role-barman", priority: 3 },
    ];

    const next = moveEmployeeSkill(skills, 0, 1);

    expect(next).toEqual([
      { roleId: "role-cuisinier", priority: 1 },
      { roleId: "role-serveur", priority: 2 },
      { roleId: "role-barman", priority: 3 },
    ]);
  });

  it("returns unchanged priority order when move is out of bounds", () => {
    const skills: EmployeeSkill[] = [
      { roleId: "role-serveur", priority: 1 },
      { roleId: "role-barman", priority: 2 },
    ];

    expect(moveEmployeeSkill(skills, 0, -1)).toEqual(skills);
    expect(moveEmployeeSkill(skills, 1, 1)).toEqual(skills);
  });
});

describe("normalizeProfileDraftForSave", () => {
  it("returns null when firstName, lastName, or skills are missing", () => {
    const base: EmployeeDraft = {
      firstName: "Camille",
      lastName: "Durand",
      status: "CONTRACT",
      weeklyContractHours: 35,
      maxHoursPerDay: 10,
      maxHoursPerWeek: 48,
      skills: [{ roleId: "role-serveur", priority: 1 }],
      fixedRestDays: [],
    };

    expect(
      normalizeProfileDraftForSave({ ...base, firstName: "   " }),
    ).toBeNull();
    expect(normalizeProfileDraftForSave({ ...base, lastName: "" })).toBeNull();
    expect(normalizeProfileDraftForSave({ ...base, skills: [] })).toBeNull();
  });

  it("normalizes CONTRACT hours, sorts fixedRestDays, and re-indexes skills", () => {
    const draft: EmployeeDraft = {
      firstName: "Camille",
      lastName: "Durand",
      status: "CONTRACT",
      weeklyContractHours: 0,
      maxHoursPerDay: 0,
      maxHoursPerWeek: 0,
      skills: [
        { roleId: "role-barman", priority: 5 },
        { roleId: "role-serveur", priority: 2 },
      ],
      fixedRestDays: [5, 1, 3],
    };

    const result = normalizeProfileDraftForSave(draft);

    expect(result).toEqual({
      ...draft,
      weeklyContractHours: 35,
      maxHoursPerDay: 10,
      maxHoursPerWeek: 48,
      fixedRestDays: [1, 3, 5],
      skills: [
        { roleId: "role-serveur", priority: 1 },
        { roleId: "role-barman", priority: 2 },
      ],
    });
  });

  it("sets weeklyContractHours to null for EXTRA employees", () => {
    const draft: EmployeeDraft = {
      firstName: "Alex",
      lastName: "Moreau",
      status: "EXTRA",
      weeklyContractHours: 35,
      maxHoursPerDay: 8,
      maxHoursPerWeek: 30,
      skills: [{ roleId: "role-serveur", priority: 1 }],
      fixedRestDays: [6, 0],
    };

    const result = normalizeProfileDraftForSave(draft);

    expect(result?.weeklyContractHours).toBeNull();
    expect(result?.maxHoursPerDay).toBe(8);
    expect(result?.maxHoursPerWeek).toBe(30);
    expect(result?.fixedRestDays).toEqual([0, 6]);
  });
});

describe("normalizeAbsenceDateRange", () => {
  it("keeps chronological start and end dates intact", () => {
    expect(normalizeAbsenceDateRange("2026-04-10", "2026-04-15")).toEqual({
      startDate: "2026-04-10",
      endDate: "2026-04-15",
    });
  });

  it("swaps reversed dates so startDate <= endDate", () => {
    expect(normalizeAbsenceDateRange("2026-04-20", "2026-04-12")).toEqual({
      startDate: "2026-04-12",
      endDate: "2026-04-20",
    });
  });

  it("handles same-day range and empty inputs", () => {
    expect(normalizeAbsenceDateRange("2026-04-12", "2026-04-12")).toEqual({
      startDate: "2026-04-12",
      endDate: "2026-04-12",
    });
    expect(normalizeAbsenceDateRange("", "2026-04-12")).toBeNull();
    expect(normalizeAbsenceDateRange("2026-04-12", "")).toBeNull();
  });
});

describe("formatEmployeeScheduleText", () => {
  const workedMidiShift: Shift = {
    id: "sh-1",
    weekKey: "2026-04-06",
    date: "2026-04-06",
    service: "MIDI",
    employeeId: "emp-1",
    roleId: "role-serveur",
    department: "SALLE",
    startTime: "11:00",
    endTime: "15:00",
    status: "WORKED",
  };

  const workedSoirShift: Shift = {
    id: "sh-2",
    weekKey: "2026-04-06",
    date: "2026-04-06",
    service: "SOIR",
    employeeId: "emp-1",
    roleId: "role-barman",
    department: "SALLE",
    startTime: "18:00",
    endTime: "23:00",
    status: "WORKED",
  };

  const restShift: Shift = {
    id: "sh-3",
    weekKey: "2026-04-06",
    date: "2026-04-07",
    service: "MIDI",
    employeeId: "emp-1",
    roleId: "role-serveur",
    department: "SALLE",
    startTime: "11:00",
    endTime: "15:00",
    status: "CP",
  };

  it("formats empty schedule and omits contract hours when null", () => {
    const text = formatEmployeeScheduleText({
      employee: { firstName: "Camille", lastName: "Durand" },
      periodLabel: "06/04 – 12/04",
      totalHours: 0,
      contractHours: null,
      shifts: [],
      rolesMap: SAMPLE_ROLES_MAP,
      operationMode: "COUPURE",
    });

    expect(text).toBe(
      [
        "📅 Planning de Camille Durand (06/04 – 12/04)",
        "Total : 0h",
        "--------------------------------",
        "Aucun créneau planifié.",
      ].join("\n"),
    );
  });

  it("formats COUPURE mode with Midi/Soir labels, worked shifts, and non-worked status labels", () => {
    const text = formatEmployeeScheduleText({
      employee: { firstName: "Camille", lastName: "Durand" },
      periodLabel: "06/04 – 12/04",
      totalHours: 9,
      contractHours: 35,
      shifts: [workedMidiShift, workedSoirShift, restShift],
      rolesMap: SAMPLE_ROLES_MAP,
      operationMode: "COUPURE",
    });

    const lines = text.split("\n");
    expect(lines[0]).toBe("📅 Planning de Camille Durand (06/04 – 12/04)");
    expect(lines[1]).toBe("Total : 9h / 35h");
    expect(lines[3]).toContain("· Midi : 11:00-15:00 (Serveur)");
    expect(lines[4]).toContain("· Soir : 18:00-23:00 (Barman)");
    expect(lines[5]).toContain("· Midi : Congés (CP)");
  });

  it("formats CONTINU mode using Continu label for MIDI service", () => {
    const text = formatEmployeeScheduleText({
      employee: { firstName: "Camille", lastName: "Durand" },
      periodLabel: "06/04 – 12/04",
      totalHours: 4,
      contractHours: null,
      shifts: [workedMidiShift],
      rolesMap: SAMPLE_ROLES_MAP,
      operationMode: "CONTINU",
    });

    const lines = text.split("\n");
    expect(lines[3]).toContain("· Continu : 11:00-15:00 (Serveur)");
  });
});
