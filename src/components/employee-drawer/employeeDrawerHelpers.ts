import { STATUS_META } from "../../data/defaults";
import type {
  Employee,
  EmployeeDraft,
  EmployeeSkill,
  OperationMode,
  Role,
  RolesMap,
  Shift,
} from "../../types";
import { formatHours, parseISODate } from "../../utils/time";

export interface FormatEmployeeScheduleTextParams {
  employee: Pick<Employee, "firstName" | "lastName">;
  periodLabel: string;
  totalHours: number;
  contractHours: number | null;
  shifts: Shift[];
  rolesMap: RolesMap;
  operationMode: OperationMode;
}

export function buildDraftFromEmployee(
  employee: Employee | undefined,
  initialDraft: EmployeeDraft | undefined,
  roles: Role[],
): EmployeeDraft {
  if (initialDraft) {
    return {
      ...initialDraft,
      skills: initialDraft.skills.map((s) => ({ ...s })),
      fixedRestDays: initialDraft.fixedRestDays
        ? [...initialDraft.fixedRestDays]
        : [],
    };
  }
  if (employee) {
    return {
      ...employee,
      skills: employee.skills.map((s) => ({ ...s })),
      fixedRestDays: employee.fixedRestDays ? [...employee.fixedRestDays] : [],
    };
  }
  return {
    firstName: "",
    lastName: "",
    status: "CONTRACT",
    weeklyContractHours: 35,
    maxHoursPerDay: 10,
    maxHoursPerWeek: 48,
    skills: roles[0] ? [{ roleId: roles[0].id, priority: 1 }] : [],
    fixedRestDays: [],
  };
}

export function toggleEmployeeSkill(
  skills: EmployeeSkill[],
  roleId: string,
): EmployeeSkill[] {
  const sorted = [...skills].sort((a, b) => a.priority - b.priority);
  const exists = sorted.some((s) => s.roleId === roleId);
  if (exists) {
    return sorted
      .filter((s) => s.roleId !== roleId)
      .map((s, idx) => ({ ...s, priority: idx + 1 }));
  }
  return [
    ...sorted.map((s, idx) => ({ ...s, priority: idx + 1 })),
    { roleId, priority: sorted.length + 1 },
  ];
}

export function moveEmployeeSkill(
  skills: EmployeeSkill[],
  index: number,
  direction: -1 | 1,
): EmployeeSkill[] {
  const sorted = [...skills].sort((a, b) => a.priority - b.priority);
  const target = index + direction;
  if (
    index < 0 ||
    index >= sorted.length ||
    target < 0 ||
    target >= sorted.length
  ) {
    return sorted.map((s, idx) => ({ ...s, priority: idx + 1 }));
  }
  const copy = [...sorted];
  const temp = copy[index];
  copy[index] = copy[target];
  copy[target] = temp;
  return copy.map((s, idx) => ({ ...s, priority: idx + 1 }));
}

export function normalizeProfileDraftForSave(
  form: EmployeeDraft,
): EmployeeDraft | null {
  const sortedSkills = [...form.skills]
    .sort((a, b) => a.priority - b.priority)
    .map((s, idx) => ({ ...s, priority: idx + 1 }));

  if (
    !form.firstName.trim() ||
    !form.lastName.trim() ||
    sortedSkills.length === 0
  ) {
    return null;
  }

  return {
    ...form,
    weeklyContractHours:
      form.status === "EXTRA" ? null : Number(form.weeklyContractHours) || 35,
    maxHoursPerDay: Number(form.maxHoursPerDay) || 10,
    maxHoursPerWeek: Number(form.maxHoursPerWeek) || 48,
    fixedRestDays: [...(form.fixedRestDays ?? [])].sort((a, b) => a - b),
    skills: sortedSkills,
  };
}

export function normalizeAbsenceDateRange(
  start: string,
  end: string,
): { startDate: string; endDate: string } | null {
  if (!start || !end) return null;
  return start <= end
    ? { startDate: start, endDate: end }
    : { startDate: end, endDate: start };
}

export function formatEmployeeScheduleText({
  employee,
  periodLabel,
  totalHours,
  contractHours,
  shifts,
  rolesMap,
  operationMode,
}: FormatEmployeeScheduleTextParams): string {
  const lines = [
    `📅 Planning de ${employee.firstName} ${employee.lastName} (${periodLabel})`,
    `Total : ${formatHours(totalHours)}${contractHours ? ` / ${formatHours(contractHours)}` : ""}`,
    "--------------------------------",
  ];

  if (shifts.length === 0) {
    lines.push("Aucun créneau planifié.");
  } else {
    for (const s of shifts) {
      const d = parseISODate(s.date).toLocaleDateString("fr-FR", {
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
      });
      const srv =
        s.service === "MIDI"
          ? operationMode === "CONTINU"
            ? "Continu"
            : "Midi"
          : "Soir";
      const role = rolesMap[s.roleId]?.name ?? "";
      const st =
        s.status === "WORKED"
          ? `${s.startTime}-${s.endTime} (${role})`
          : STATUS_META[s.status].label;
      lines.push(`${d} · ${srv} : ${st}`);
    }
  }

  return lines.join("\n");
}
