import type { Database, DateInfo, ServiceType, Shift } from "../../types";
import { employeeSlotKey } from "../../utils/keys";
import {
  addDays,
  formatDateISO,
  generateId,
  getISOWeekKey,
  getWeekDates,
  parseISODate,
} from "../../utils/time";
import type { ExpectedSlotsGetter, HalfDayConfigGetter } from "../analytics";
import { ShiftBook } from "../shiftBook";
import {
  canEmployeeWorkSlotBase,
  getEffectiveShiftHours,
  getSkillPriority,
  resolveSlotTiming,
} from "./rules";

export interface FillExtrasResult {
  shifts: Shift[];
  addedCount: number;
  hasExtras: boolean;
}

export interface CopyWeekResult {
  shifts: Shift[];
  copiedCount: number;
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

  const currentWeekKey = getISOWeekKey(activeMonday);
  const currentDateSet = new Set(weekDates.map((d) => d.iso));

  // Preserve locked shifts already on the target week
  const keptCurrentLocked = db.shifts.filter(
    (s) => currentDateSet.has(s.date) && s.isLocked === true,
  );
  const lockedSlotKeys = new Set(
    keptCurrentLocked.map((s) =>
      employeeSlotKey(s.employeeId, s.date, s.service),
    ),
  );

  const cloned: Shift[] = [];
  for (const s of prevShifts) {
    const nextDate = formatDateISO(addDays(parseISODate(s.date), 7));
    if (
      lockedSlotKeys.has(employeeSlotKey(s.employeeId, nextDate, s.service))
    ) {
      continue;
    }
    const copy: Shift = {
      ...s,
      id: generateId("sh_cpy"),
      weekKey: currentWeekKey,
      date: nextDate,
    };
    delete copy.isLocked;
    cloned.push(copy);
  }

  return {
    shifts: [
      ...db.shifts.filter((s) => !currentDateSet.has(s.date)),
      ...keptCurrentLocked,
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
  getExpectedSlots?: ExpectedSlotsGetter,
): FillExtrasResult {
  const extras = db.employees.filter((e) => e.active && e.status === "EXTRA");
  if (extras.length === 0) {
    return { shifts: db.shifts, addedCount: 0, hasExtras: false };
  }

  let addedCount = 0;
  const weekDateSet = new Set(weekDates.map((d) => d.iso));
  const book = new ShiftBook([...db.shifts], weekDateSet, (s) =>
    getEffectiveShiftHours(db, s),
  );
  const wk = formatDateISO(activeMonday);

  for (const dObj of weekDates) {
    for (const srv of activeServices) {
      const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
      if (!cfg.isOpen) continue;

      for (const role of db.roles) {
        const needed = cfg.requiredHeadcount[role.id] ?? 0;
        if (needed <= 0) continue;

        let assigned = book.assignedCount(dObj.iso, srv, role.id);
        const expectedSlots = getExpectedSlots
          ? getExpectedSlots(dObj.iso, dObj.dayOfWeek, srv, role.id)
          : [];

        while (assigned < needed) {
          const {
            startTime: slotStart,
            endTime: slotEnd,
            breakMinutes: slotBreak,
            dur: slotDur,
          } = resolveSlotTiming(cfg, expectedSlots[assigned], db);
          const candidates = extras
            .filter(
              (emp) =>
                book.weeklyHours(emp.id) + slotDur <= emp.maxHoursPerWeek &&
                canEmployeeWorkSlotBase(
                  db,
                  book,
                  emp,
                  dObj,
                  srv,
                  role.id,
                  slotStart,
                  slotEnd,
                  slotDur,
                ),
            )
            .sort((a, b) => {
              const pDiff =
                getSkillPriority(a, role.id) - getSkillPriority(b, role.id);
              if (pDiff !== 0) return pDiff;
              return book.weeklyHours(a.id) - book.weeklyHours(b.id);
            });

          if (candidates.length === 0) break;
          const chosen = candidates[0];
          const newExtraShift: Shift = {
            id: generateId("sh_ext"),
            weekKey: wk,
            date: dObj.iso,
            service: srv,
            employeeId: chosen.id,
            roleId: role.id,
            department: role.department,
            startTime: slotStart,
            endTime: slotEnd,
            status: "WORKED",
            isAutoFilledExtra: true,
          };
          if (slotBreak !== undefined) {
            newExtraShift.breakMinutes = slotBreak;
          }
          book.add(newExtraShift);
          assigned++;
          addedCount++;
        }
      }
    }
  }

  return { shifts: book.shifts, addedCount, hasExtras: true };
}
