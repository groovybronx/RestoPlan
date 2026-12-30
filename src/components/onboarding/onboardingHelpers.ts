import { createEmptyDatabase, DEFAULT_SETTINGS } from "../../data/defaults";
import type { Database, Employee, OperationMode, Role } from "../../types";

export interface OnboardingSettingsDraft {
  restaurantName: string;
  operationMode: OperationMode;
  defaultMidiStart: string;
  defaultMidiEnd: string;
  defaultSoirStart: string;
  defaultSoirEnd: string;
  enableDailyRestRule: boolean;
  minDailyRestHours: number;
  enableDailyAmplitudeRule: boolean;
  maxDailyAmplitudeHours: number;
  enableMealBreak: boolean;
  defaultBreakMinutes: number;
  minWeeklyRestDays: number;
  requireConsecutiveRestDays: boolean;
}

export function createInitialOnboardingSettings(): OnboardingSettingsDraft {
  return {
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
  };
}

export function reconcileEmployeesAfterRoleRemoval(
  employees: Employee[],
  removedRoleId: string,
): Employee[] {
  return employees.map((emp) => ({
    ...emp,
    skills: emp.skills.filter((sk) => sk.roleId !== removedRoleId),
  }));
}

export function hasEmployeesWithoutValidRole(
  employees: Employee[],
  availableRoles: Role[],
): boolean {
  return employees.some(
    (emp) =>
      emp.skills.length === 0 ||
      !emp.skills.some((sk) => availableRoles.some((r) => r.id === sk.roleId)),
  );
}

export function buildOnboardingDatabase(
  settings: OnboardingSettingsDraft,
  availableRoles: Role[],
  employees: Employee[],
): Database {
  const trimmedName = settings.restaurantName.trim() || "Mon Restaurant";
  const updatedSchedule = DEFAULT_SETTINGS.scheduleConfig.map((cfg) => ({
    ...cfg,
    startTime:
      cfg.service === "MIDI"
        ? settings.defaultMidiStart
        : settings.defaultSoirStart,
    endTime:
      cfg.service === "MIDI"
        ? settings.defaultMidiEnd
        : settings.defaultSoirEnd,
    requiredHeadcount: Object.fromEntries(availableRoles.map((r) => [r.id, 0])),
  }));

  const availableRoleIds = new Set(availableRoles.map((r) => r.id));
  const reconciledEmployees = employees.map((emp) => ({
    ...emp,
    skills: emp.skills.filter((sk) => availableRoleIds.has(sk.roleId)),
  }));

  return createEmptyDatabase(
    {
      restaurantName: trimmedName,
      operationMode: settings.operationMode,
      defaultMidiStart: settings.defaultMidiStart,
      defaultMidiEnd: settings.defaultMidiEnd,
      defaultSoirStart: settings.defaultSoirStart,
      defaultSoirEnd: settings.defaultSoirEnd,
      enableDailyRestRule: settings.enableDailyRestRule,
      minDailyRestHours: Math.max(0, settings.minDailyRestHours),
      enableDailyAmplitudeRule: settings.enableDailyAmplitudeRule,
      maxDailyAmplitudeHours: Math.max(1, settings.maxDailyAmplitudeHours),
      enableMealBreak: settings.enableMealBreak,
      defaultBreakMinutes: Math.max(
        0,
        Math.round(settings.defaultBreakMinutes),
      ),
      minWeeklyRestDays: Math.max(0, Math.min(3, settings.minWeeklyRestDays)),
      requireConsecutiveRestDays: settings.requireConsecutiveRestDays,
      scheduleConfig: updatedSchedule,
    },
    availableRoles.map((r, idx) => ({ ...r, sortOrder: idx + 1 })),
    reconciledEmployees,
  );
}
