import { useCallback, useMemo } from "react";
import {
  computeAnalytics,
  type ExpectedSlotsGetter,
  type HalfDayConfigGetter,
} from "../domain/analytics";
import {
  buildExpectedSlotsGetterForTemplate,
  buildHalfDayConfigGetterForTemplate,
  resolveTemplateForWeek,
} from "../domain/weekTemplates";
import type {
  CalendarWeek,
  Database,
  DateInfo,
  Employee,
  ExpectedShiftSlot,
  PeriodMode,
  Role,
  RolesMap,
  ScheduleAnalytics,
  ServiceType,
  Shift,
  ShiftInput,
  WeekTemplate,
} from "../types";
import {
  DAYS,
  formatDateISO,
  getDayOfWeekIndex,
  getISOWeekKey,
  getMonthCalendarWeeks,
  getMonthDates,
  getMondayOfWeek,
  getWeekDates,
  parseISODate,
} from "../utils/time";
import { isWeekPublishedInDb } from "./usePlanningActions";

export interface PlanningDerivedState {
  rolesMap: RolesMap;
  salleRoles: Role[];
  cuisineRoles: Role[];
  activeServices: ServiceType[];
  activeWeekTemplate: WeekTemplate;
  getHalfDayConfig: HalfDayConfigGetter;
  getHalfDayConfigForWeek: (weekKey: string) => HalfDayConfigGetter;
  getTemplateForWeek: (weekKey: string) => WeekTemplate;
  getExpectedSlots: ExpectedSlotsGetter;
  activeMonday: Date;
  weekDates: DateInfo[];
  monthWeeks: CalendarWeek[];
  activeDateInfo: DateInfo;
  periodDates: DateInfo[];
  periodLabel: string;
  activeWeekKey: string;
  isWeekPublished: boolean;
  lockedDateSet: Set<string>;
  weekShifts: Shift[];
  periodShifts: Shift[];
  salleEmployees: Employee[];
  cuisineEmployees: Employee[];
  closedDays: number[];
  analytics: ScheduleAnalytics;
}

export function buildRolesMap(roles: Role[]): RolesMap {
  const map: RolesMap = {};
  for (const role of roles) {
    map[role.id] = role;
  }
  return map;
}

export function partitionActiveEmployeesByDepartment(
  employees: Employee[],
  rolesMap: RolesMap,
): { salleEmployees: Employee[]; cuisineEmployees: Employee[] } {
  const salle: Employee[] = [];
  const cuisine: Employee[] = [];

  for (const emp of employees) {
    if (!emp.active) continue;
    const sortedSkills = [...emp.skills].sort(
      (a, b) => a.priority - b.priority,
    );
    const primaryRole = sortedSkills[0]
      ? rolesMap[sortedSkills[0].roleId]
      : undefined;
    if (primaryRole?.department === "CUISINE") cuisine.push(emp);
    else salle.push(emp);
  }

  const sortFn = (a: Employee, b: Employee): number => {
    if (a.status !== b.status) return a.status === "CONTRACT" ? -1 : 1;
    return `${a.firstName} ${a.lastName}`.localeCompare(
      `${b.firstName} ${b.lastName}`,
    );
  };

  return {
    salleEmployees: salle.sort(sortFn),
    cuisineEmployees: cuisine.sort(sortFn),
  };
}

export function formatPeriodLabel(
  periodMode: PeriodMode,
  currentDate: Date,
  weekDates: DateInfo[],
): string {
  if (periodMode === "DAY") {
    return currentDate.toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }
  if (periodMode === "WEEK") {
    const start = weekDates[0].date.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
    });
    const end = weekDates[6].date.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    return `${start} - ${end}`;
  }
  return currentDate.toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
  });
}

export function getClosedDayIndices(
  activeServices: ServiceType[],
  getHalfDayConfig: HalfDayConfigGetter,
): number[] {
  return [0, 1, 2, 3, 4, 5, 6].filter(
    (day) => !activeServices.some((srv) => getHalfDayConfig(day, srv).isOpen),
  );
}

interface CreateSlotShiftInputParams {
  roleId: string;
  dateIso: string;
  service: ServiceType;
  employeeId: string;
  employees: Employee[];
  rolesMap: RolesMap;
  getHalfDayConfig: HalfDayConfigGetter;
  expectedShift?: ExpectedShiftSlot;
}

export function createSlotShiftInput({
  roleId,
  dateIso,
  service,
  employeeId,
  employees,
  rolesMap,
  getHalfDayConfig,
  expectedShift,
}: CreateSlotShiftInputParams): ShiftInput {
  const cfg = getHalfDayConfig(
    getDayOfWeekIndex(parseISODate(dateIso)),
    service,
  );
  const emp = employees.find((e) => e.id === employeeId);
  const input: ShiftInput = {
    employeeId,
    date: dateIso,
    service,
    roleId,
    department: rolesMap[roleId]?.department ?? "SALLE",
    startTime: expectedShift?.startTime ?? cfg.startTime,
    endTime: expectedShift?.endTime ?? cfg.endTime,
    status: "WORKED",
    isAutoFilledExtra: emp?.status === "EXTRA",
  };
  if (expectedShift?.breakMinutes !== undefined) {
    input.breakMinutes = expectedShift.breakMinutes;
  }
  return input;
}

interface UsePlanningDerivedStateParams {
  db: Database;
  periodMode: PeriodMode;
  currentDate: Date;
}

export function usePlanningDerivedState({
  db,
  periodMode,
  currentDate,
}: UsePlanningDerivedStateParams): PlanningDerivedState {
  const rolesMap = useMemo<RolesMap>(() => buildRolesMap(db.roles), [db.roles]);

  const salleRoles = useMemo(
    () =>
      db.roles
        .filter((r) => r.department === "SALLE")
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [db.roles],
  );

  const cuisineRoles = useMemo(
    () =>
      db.roles
        .filter((r) => r.department === "CUISINE")
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [db.roles],
  );

  const activeServices = useMemo<ServiceType[]>(
    () =>
      db.settings.operationMode === "CONTINU" ? ["MIDI"] : ["MIDI", "SOIR"],
    [db.settings.operationMode],
  );

  const activeMonday = useMemo(
    () => getMondayOfWeek(currentDate),
    [currentDate],
  );
  const weekDates = useMemo(() => getWeekDates(activeMonday), [activeMonday]);
  const activeWeekKey = useMemo(
    () => getISOWeekKey(activeMonday),
    [activeMonday],
  );

  const getTemplateForWeek = useCallback(
    (weekKey: string): WeekTemplate => resolveTemplateForWeek(db, weekKey),
    [db],
  );

  const activeWeekTemplate = useMemo(
    () => getTemplateForWeek(activeWeekKey),
    [getTemplateForWeek, activeWeekKey],
  );

  const getHalfDayConfigForWeek = useCallback(
    (weekKey: string): HalfDayConfigGetter =>
      buildHalfDayConfigGetterForTemplate(
        resolveTemplateForWeek(db, weekKey),
        db.settings,
      ),
    [db],
  );

  const getHalfDayConfig = useMemo<HalfDayConfigGetter>(
    () => buildHalfDayConfigGetterForTemplate(activeWeekTemplate, db.settings),
    [activeWeekTemplate, db.settings],
  );

  const getExpectedSlots = useMemo<ExpectedSlotsGetter>(
    () => buildExpectedSlotsGetterForTemplate(activeWeekTemplate),
    [activeWeekTemplate],
  );

  const monthWeeks = useMemo(
    () =>
      getMonthCalendarWeeks(currentDate.getFullYear(), currentDate.getMonth()),
    [currentDate],
  );

  const activeDateInfo = useMemo<DateInfo>(() => {
    const dayOfWeek = getDayOfWeekIndex(currentDate);
    return {
      date: currentDate,
      iso: formatDateISO(currentDate),
      dayOfWeek,
      label: DAYS[dayOfWeek].label,
      short: DAYS[dayOfWeek].short,
      dayNum: currentDate.getDate(),
      monthShort: currentDate.toLocaleDateString("fr-FR", { month: "short" }),
    };
  }, [currentDate]);

  const periodDates = useMemo(
    () =>
      periodMode === "DAY"
        ? [activeDateInfo]
        : periodMode === "WEEK"
          ? weekDates
          : getMonthDates(currentDate.getFullYear(), currentDate.getMonth()),
    [periodMode, activeDateInfo, weekDates, currentDate],
  );

  const periodLabel = useMemo(
    () => formatPeriodLabel(periodMode, currentDate, weekDates),
    [periodMode, currentDate, weekDates],
  );

  const isWeekPublished = useMemo(
    () => isWeekPublishedInDb(db, activeWeekKey),
    [db, activeWeekKey],
  );
  const lockedDateSet = useMemo(
    () => new Set(db.lockedDates ?? []),
    [db.lockedDates],
  );

  const weekShifts = useMemo(() => {
    const wSet = new Set(weekDates.map((d) => d.iso));
    return db.shifts.filter((s) => wSet.has(s.date));
  }, [db.shifts, weekDates]);

  const periodShifts = useMemo(() => {
    const pSet = new Set(periodDates.map((d) => d.iso));
    return db.shifts.filter((s) => pSet.has(s.date));
  }, [db.shifts, periodDates]);

  const { salleEmployees, cuisineEmployees } = useMemo(
    () => partitionActiveEmployeesByDepartment(db.employees, rolesMap),
    [db.employees, rolesMap],
  );

  const closedDays = useMemo(
    () => getClosedDayIndices(activeServices, getHalfDayConfig),
    [activeServices, getHalfDayConfig],
  );

  const analytics = useMemo(
    () =>
      computeAnalytics({
        db,
        periodMode,
        periodDates,
        periodShifts,
        weekDates,
        weekShifts,
        activeServices,
        getHalfDayConfig,
        getExpectedSlots,
      }),
    [
      db,
      periodMode,
      periodDates,
      periodShifts,
      weekDates,
      weekShifts,
      activeServices,
      getHalfDayConfig,
      getExpectedSlots,
    ],
  );

  return {
    rolesMap,
    salleRoles,
    cuisineRoles,
    activeServices,
    activeWeekTemplate,
    getHalfDayConfig,
    getHalfDayConfigForWeek,
    getTemplateForWeek,
    getExpectedSlots,
    activeMonday,
    weekDates,
    monthWeeks,
    activeDateInfo,
    periodDates,
    periodLabel,
    activeWeekKey,
    isWeekPublished,
    lockedDateSet,
    weekShifts,
    periodShifts,
    salleEmployees,
    cuisineEmployees,
    closedDays,
    analytics,
  };
}
