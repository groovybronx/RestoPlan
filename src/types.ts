export type Department = "SALLE" | "CUISINE";

export type ServiceType = "MIDI" | "SOIR";

export type OperationMode = "COUPURE" | "CONTINU" | "MIXTE";

export type EmployeeStatus = "CONTRACT" | "EXTRA";

export type ShiftStatus = "WORKED" | "REST" | "CP" | "AM";

export type AbsenceType = "CONGE_PAYE" | "MALADIE" | "REPOS_EXC";

export type ImportMode = "replace" | "merge";

export type AlertSeverity = "WARNING" | "ERROR";

export type ActiveTab =
  "planning" | "templates" | "team" | "stats" | "settings";

export type PeriodMode = "DAY" | "WEEK" | "MONTH";

export type PlanningMode = "EMPLOYEE" | "ROLE";

export type ToastType = "success" | "info" | "error";

export interface DayInfo {
  index: number;
  label: string;
  short: string;
}

export interface DateInfo {
  date: Date;
  iso: string;
  dayOfWeek: number;
  label: string;
  short: string;
  dayNum: number;
  monthShort: string;
}

export interface CalendarDateInfo extends DateInfo {
  inCurrentMonth: boolean;
}

export interface CalendarWeek {
  mondayIso: string;
  days: CalendarDateInfo[];
}

export interface Role {
  id: string;
  name: string;
  department: Department;
  color: string;
  sortOrder: number;
  isManager?: boolean;
  updatedAt?: string; // ISO timestamp for future sync conflict resolution
}

export interface EmployeeSkill {
  roleId: string;
  priority: number;
}

export interface EmployeeFixedShift {
  dayOfWeek: number; // 0 = Monday .. 6 = Sunday
  service: ServiceType;
  roleId: string;
  department: Department;
  startTime: string;
  endTime: string;
  breakMinutes?: number;
  status: "WORKED" | "REST";
}

export interface EmployeeFixedSchedule {
  autoApplyOnAutoSchedule: boolean;
  shifts: EmployeeFixedShift[];
}

export interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  status: EmployeeStatus;
  weeklyContractHours: number | null;
  maxHoursPerDay: number;
  maxHoursPerWeek: number;
  skills: EmployeeSkill[];
  fixedSchedule?: EmployeeFixedSchedule;
  active: boolean;
  updatedAt?: string; // ISO timestamp for future sync conflict resolution
}

export type EmployeeDraft = Omit<Employee, "id" | "active"> & {
  id?: string;
  active?: boolean;
};

export interface Shift {
  id: string;
  weekKey: string;
  date: string; // YYYY-MM-DD
  service: ServiceType;
  employeeId: string;
  roleId: string;
  department: Department;
  startTime: string;
  endTime: string;
  breakMinutes?: number;
  status: ShiftStatus;
  isAutoFilledExtra?: boolean;
  /** Protects the shift from auto-scheduling and bulk overwrites while remaining manually editable. */
  isLocked?: boolean;
  updatedAt?: string; // ISO timestamp for future sync conflict resolution
}

export interface ShiftTemplate {
  id: string;
  name: string;
  service: ServiceType;
  roleId?: string;
  startTime: string;
  endTime: string;
  breakMinutes?: number;
  updatedAt?: string; // ISO timestamp for future sync conflict resolution
}

export interface WeekTemplateShift {
  id: string;
  dayOfWeek: number; // 0 = Monday .. 6 = Sunday
  service: ServiceType;
  employeeId?: string;
  roleId: string;
  department: Department;
  startTime: string;
  endTime: string;
  breakMinutes?: number;
  status: ShiftStatus;
}

export interface WeekTemplate {
  id: string;
  name: string;
  description?: string;
  color: string;
  isDefault?: boolean;
  /** Optional per-slot open/closed overrides keyed by "${dayOfWeek}|${service}". */
  openSlots?: Record<string, boolean>;
  createdAt: string; // ISO timestamp
  updatedAt?: string; // ISO timestamp for future sync conflict resolution
  shifts: WeekTemplateShift[];
}

export interface ExpectedShiftSlot {
  startTime: string;
  endTime: string;
  breakMinutes?: number;
}

export type ShiftInput = Omit<Shift, "id" | "weekKey">;

export interface HalfDayConfig {
  dayOfWeek: number;
  service: ServiceType;
  isOpen: boolean;
  startTime: string;
  endTime: string;
  requiredHeadcount: Record<string, number>;
}

export interface Settings {
  id: string;
  restaurantName: string;
  operationMode: OperationMode;
  enableDailyRestRule: boolean;
  minDailyRestHours: number;
  enableDailyAmplitudeRule: boolean;
  maxDailyAmplitudeHours: number;
  enableMealBreak: boolean;
  defaultBreakMinutes: number;
  minWeeklyRestDays: number;
  requireConsecutiveRestDays: boolean;
  defaultMidiStart: string;
  defaultMidiEnd: string;
  defaultSoirStart: string;
  defaultSoirEnd: string;
  scheduleConfig: HalfDayConfig[];
}

export interface Absence {
  id: string;
  employeeId: string;
  type: AbsenceType;
  startDate: string; // YYYY-MM-DD (inclusive)
  endDate: string; // YYYY-MM-DD (inclusive)
  note?: string;
  updatedAt?: string; // ISO timestamp for future sync conflict resolution
}

export interface Database {
  settings: Settings;
  roles: Role[];
  employees: Employee[];
  shifts: Shift[];
  absences: Absence[];
  shiftTemplates?: ShiftTemplate[];
  weekTemplates?: WeekTemplate[];
  weekTemplateAssignments?: Record<string, string>;
  publishedWeekTemplates?: Record<string, WeekTemplate>;
  lockedDates?: string[];
  publishedWeeks?: string[];
}

export interface DatabaseSnapshot {
  id: string;
  createdAt: string;
  reason: string;
  data: Database;
}

/**
 * Tracks which optional sections were actually provided by an imported file,
 * so merge mode does not overwrite customized settings or roles with defaults.
 */
export interface ImportMergeHints {
  settingsPatch: Partial<Settings>;
  hasRoles: boolean;
}

export interface ParseImportResult {
  ok: true;
  database: Database;
  mergeHints: ImportMergeHints;
  counts: {
    roles: number;
    employees: number;
    shifts: number;
    absences: number;
  };
}

export interface ParseImportError {
  ok: false;
  error: string;
}

export type ParseImportOutcome = ParseImportResult | ParseImportError;

export interface ScheduleAlert {
  id: string;
  severity: AlertSeverity;
  employeeId?: string;
  date?: string;
  service?: ServiceType;
  roleId?: string;
  message: string;
}

export interface UnderstaffedSlot {
  dateIso: string;
  service: ServiceType;
  roleId: string;
  needed: number;
  assigned: number;
  missing: number;
  expectedShifts?: ExpectedShiftSlot[];
}

export interface RoleStat {
  role: Role;
  neededHours: number;
  plannedHours: number;
  extraHours: number;
  neededSlots: number;
  assignedSlots: number;
}

export interface ScheduleAnalytics {
  employeeHours: Record<string, number>;
  employeeDailyHours: Record<string, Record<string, number>>;
  employeeRestDays: Record<string, number>;
  roleStats: Record<string, RoleStat>;
  alerts: ScheduleAlert[];
  understaffedSlots: UnderstaffedSlot[];
  totalPlannedHours: number;
  totalNeededHours: number;
  contractHoursPlanned: number;
  extraHoursPlanned: number;
  totalContractHours: number;
  coverageRate: number;
  weekFactor: number;
}

export interface ShiftModalState {
  employeeId: string;
  dateIso: string;
  service: ServiceType;
  existingShift: Shift | null;
}

export interface QuickAssignModalState {
  roleId: string;
  dateIso: string;
  service: ServiceType;
}

export type EmployeeDrawerTab = "overview" | "profile" | "absences";

export type EmployeeDrawerState =
  | { mode: "create"; initialDraft: EmployeeDraft }
  | { mode: "view"; employeeId: string; initialTab?: EmployeeDrawerTab };

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastState {
  message: string;
  type: ToastType;
  action?: ToastAction;
}

export interface StatusMetaItem {
  label: string;
  short: string;
  badge: string;
}

export type RolesMap = Record<string, Role>;
