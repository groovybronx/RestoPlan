import type {
  Database,
  DateInfo,
  Employee,
  ServiceType,
  Shift,
} from "../types";
import {
  addDays,
  calculateDurationHours,
  formatDateISO,
  generateId,
  getWeekDates,
  parseISODate,
} from "../utils/time";
import { isEmployeeBlockedOnSlot } from "./absences";
import type { HalfDayConfigGetter } from "./analytics";

export interface FillExtrasResult {
  shifts: Shift[];
  addedCount: number;
  hasExtras: boolean;
}

export interface CopyWeekResult {
  shifts: Shift[];
  copiedCount: number;
}

function getEmpWeeklyHours(
  shifts: Shift[],
  employeeId: string,
  weekDateSet: Set<string>,
): number {
  return shifts
    .filter(
      (s) =>
        s.employeeId === employeeId &&
        weekDateSet.has(s.date) &&
        s.status === "WORKED",
    )
    .reduce(
      (sum, s) => sum + calculateDurationHours(s.startTime, s.endTime),
      0,
    );
}

function getEmpDailyHours(
  shifts: Shift[],
  employeeId: string,
  dateIso: string,
): number {
  return shifts
    .filter(
      (s) =>
        s.employeeId === employeeId &&
        s.date === dateIso &&
        s.status === "WORKED",
    )
    .reduce(
      (sum, s) => sum + calculateDurationHours(s.startTime, s.endTime),
      0,
    );
}

function getSkillPriority(emp: Employee, roleId: string): number {
  return emp.skills.find((sk) => sk.roleId === roleId)?.priority ?? 99;
}

export function copyPreviousWeekShifts(
  db: Database,
  activeMonday: Date,
  weekDates: DateInfo[],
): CopyWeekResult {
  const prevMonday = addDays(activeMonday, -7);
  const prevDateSet = new Set(getWeekDates(prevMonday).map((d) => d.iso));
  const prevShifts = db.shifts.filter((s) => prevDateSet.has(s.date));

  if (prevShifts.length === 0) {
    return { shifts: db.shifts, copiedCount: 0 };
  }

  const currentWeekKey = formatDateISO(activeMonday);
  const currentDateSet = new Set(weekDates.map((d) => d.iso));

  const cloned: Shift[] = prevShifts.map((s) => ({
    ...s,
    id: generateId("sh_cpy"),
    weekKey: currentWeekKey,
    date: formatDateISO(addDays(parseISODate(s.date), 7)),
  }));

  return {
    shifts: [
      ...db.shifts.filter((s) => !currentDateSet.has(s.date)),
      ...cloned,
    ],
    copiedCount: cloned.length,
  };
}

export function fillGapsWithExtras(
  db: Database,
  activeMonday: Date,
  weekDates: DateInfo[],
  activeServices: ServiceType[],
  getHalfDayConfig: HalfDayConfigGetter,
): FillExtrasResult {
  const extras = db.employees.filter((e) => e.active && e.status === "EXTRA");
  if (extras.length === 0) {
    return { shifts: db.shifts, addedCount: 0, hasExtras: false };
  }

  let addedCount = 0;
  const newShifts: Shift[] = [...db.shifts];
  const weekDateSet = new Set(weekDates.map((d) => d.iso));
  const wk = formatDateISO(activeMonday);

  for (const dObj of weekDates) {
    for (const srv of activeServices) {
      const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
      if (!cfg.isOpen) continue;
      const dur = calculateDurationHours(cfg.startTime, cfg.endTime);

      for (const role of db.roles) {
        const needed = cfg.requiredHeadcount[role.id] ?? 0;
        if (needed <= 0) continue;

        let assigned = newShifts.filter(
          (s) =>
            s.date === dObj.iso &&
            s.service === srv &&
            s.roleId === role.id &&
            s.status === "WORKED",
        ).length;

        while (assigned < needed) {
          const candidates = extras
            .filter((emp) => {
              const alreadyBooked = newShifts.some(
                (s) =>
                  s.employeeId === emp.id &&
                  s.date === dObj.iso &&
                  s.service === srv,
              );
              if (alreadyBooked) return false;
              if (
                isEmployeeBlockedOnSlot(
                  db.absences,
                  db.unavailabilities,
                  emp.id,
                  dObj.iso,
                  dObj.dayOfWeek,
                  srv,
                )
              ) {
                return false;
              }
              if (!emp.skills.some((sk) => sk.roleId === role.id)) return false;
              if (
                getEmpWeeklyHours(newShifts, emp.id, weekDateSet) + dur >
                emp.maxHoursPerWeek
              ) {
                return false;
              }
              return true;
            })
            .sort((a, b) => {
              const pDiff =
                getSkillPriority(a, role.id) - getSkillPriority(b, role.id);
              if (pDiff !== 0) return pDiff;
              return (
                getEmpWeeklyHours(newShifts, a.id, weekDateSet) -
                getEmpWeeklyHours(newShifts, b.id, weekDateSet)
              );
            });

          if (candidates.length === 0) break;
          const chosen = candidates[0];
          newShifts.push({
            id: generateId("sh_ext"),
            weekKey: wk,
            date: dObj.iso,
            service: srv,
            employeeId: chosen.id,
            roleId: role.id,
            department: role.department,
            startTime: cfg.startTime,
            endTime: cfg.endTime,
            status: "WORKED",
            isAutoFilledExtra: true,
          });
          assigned++;
          addedCount++;
        }
      }
    }
  }

  return { shifts: newShifts, addedCount, hasExtras: true };
}

export function autoPlanWeek(
  db: Database,
  activeMonday: Date,
  weekDates: DateInfo[],
  activeServices: ServiceType[],
  getHalfDayConfig: HalfDayConfigGetter,
): Shift[] {
  const weekDateSet = new Set(weekDates.map((d) => d.iso));
  const wk = formatDateISO(activeMonday);
  // Keep other weeks + already set REST/CP/AM shifts on the active week
  const newShifts: Shift[] = db.shifts.filter(
    (s) => !weekDateSet.has(s.date) || s.status !== "WORKED",
  );
  const contracted = db.employees.filter(
    (e) => e.active && e.status === "CONTRACT",
  );
  const extras = db.employees.filter((e) => e.active && e.status === "EXTRA");

  const fillPool = (pool: Employee[], isExtra: boolean): void => {
    for (const dObj of weekDates) {
      for (const srv of activeServices) {
        const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
        if (!cfg.isOpen) continue;
        const dur = calculateDurationHours(cfg.startTime, cfg.endTime);

        for (const role of db.roles) {
          const needed = cfg.requiredHeadcount[role.id] ?? 0;
          if (needed <= 0) continue;

          let assigned = newShifts.filter(
            (s) =>
              s.date === dObj.iso &&
              s.service === srv &&
              s.roleId === role.id &&
              s.status === "WORKED",
          ).length;

          while (assigned < needed) {
            const candidates = pool
              .filter((emp) => {
                const alreadyBooked = newShifts.some(
                  (s) =>
                    s.employeeId === emp.id &&
                    s.date === dObj.iso &&
                    s.service === srv,
                );
                if (alreadyBooked) return false;
                if (
                  isEmployeeBlockedOnSlot(
                    db.absences,
                    db.unavailabilities,
                    emp.id,
                    dObj.iso,
                    dObj.dayOfWeek,
                    srv,
                  )
                ) {
                  return false;
                }
                if (!emp.skills.some((sk) => sk.roleId === role.id))
                  return false;
                const maxW =
                  !isExtra && emp.weeklyContractHours
                    ? emp.weeklyContractHours
                    : emp.maxHoursPerWeek;
                if (
                  getEmpWeeklyHours(newShifts, emp.id, weekDateSet) + dur >
                  maxW
                )
                  return false;
                if (
                  getEmpDailyHours(newShifts, emp.id, dObj.iso) + dur >
                  emp.maxHoursPerDay
                ) {
                  return false;
                }
                return true;
              })
              .sort((a, b) => {
                const pDiff =
                  getSkillPriority(a, role.id) - getSkillPriority(b, role.id);
                if (pDiff !== 0) return pDiff;
                return (
                  getEmpWeeklyHours(newShifts, a.id, weekDateSet) -
                  getEmpWeeklyHours(newShifts, b.id, weekDateSet)
                );
              });

            if (candidates.length === 0) break;
            const chosen = candidates[0];
            newShifts.push({
              id: generateId(isExtra ? "sh_ext" : "sh_auto"),
              weekKey: wk,
              date: dObj.iso,
              service: srv,
              employeeId: chosen.id,
              roleId: role.id,
              department: role.department,
              startTime: cfg.startTime,
              endTime: cfg.endTime,
              status: "WORKED",
              isAutoFilledExtra: isExtra,
            });
            assigned++;
          }
        }
      }
    }
  };

  fillPool(contracted, false);
  fillPool(extras, true);

  return newShifts;
}
