import type {
  Database,
  DateInfo,
  Employee,
  ExpectedShiftSlot,
  HalfDayConfig,
  Role,
  ServiceType,
  Shift,
} from "../types";
import { employeeSlotKey } from "../utils/keys";
import {
  addDays,
  calculateDailyAmplitudeHours,
  calculateNetShiftHours,
  calculateRestMinutesBetweenShifts,
  formatDateISO,
  generateId,
  getISOWeekKey,
  getWeekDates,
  parseISODate,
} from "../utils/time";
import { isEmployeeBlockedOnSlot } from "./absences";
import {
  type ExpectedSlotsGetter,
  getLongestConsecutiveRestUnits,
  getRequiredRestUnits,
  type HalfDayConfigGetter,
} from "./analytics";
import { previewFixedScheduleApplication } from "./fixedSchedule";
import { ShiftBook } from "./shiftBook";

export interface AutoPlanResult {
  shifts: Shift[];
  injectedFixedCount: number;
  skippedFixedConflicts: number;
}

export interface FillExtrasResult {
  shifts: Shift[];
  addedCount: number;
  hasExtras: boolean;
}

export interface CopyWeekResult {
  shifts: Shift[];
  copiedCount: number;
}

interface SlotRequirement {
  dayIdx: number;
  dObj: DateInfo;
  srv: ServiceType;
  srvIdx: number;
  slotIndex: number;
  cfg: HalfDayConfig;
  dur: number;
  role: Role;
  needed: number;
}

function getSkillPriority(emp: Employee, roleId: string): number {
  return emp.skills.find((sk) => sk.roleId === roleId)?.priority ?? 99;
}

function getContractTarget(emp: Employee): number {
  return emp.weeklyContractHours && emp.weeklyContractHours > 0
    ? emp.weeklyContractHours
    : emp.maxHoursPerWeek;
}

function getEffectiveShiftHours(db: Database, shift: Shift): number {
  return calculateNetShiftHours(shift, db.settings);
}

function getEffectiveSlotHours(db: Database, cfg: HalfDayConfig): number {
  return calculateNetShiftHours(cfg, db.settings);
}

function resolveSlotTiming(
  cfg: HalfDayConfig,
  expectedSlot: ExpectedShiftSlot | undefined,
  db: Database,
): {
  startTime: string;
  endTime: string;
  breakMinutes: number | undefined;
  dur: number;
} {
  const startTime = expectedSlot?.startTime ?? cfg.startTime;
  const endTime = expectedSlot?.endTime ?? cfg.endTime;
  const breakMinutes = expectedSlot?.breakMinutes;
  const dur = calculateNetShiftHours(
    { startTime, endTime, breakMinutes },
    db.settings,
  );
  return { startTime, endTime, breakMinutes, dur };
}

function violatesDailyAmplitudeRule(
  db: Database,
  book: ShiftBook,
  employeeId: string,
  dateIso: string,
  startTime: string,
  endTime: string,
): boolean {
  if (!db.settings.enableDailyAmplitudeRule) return false;
  const dayShifts: Array<{ startTime: string; endTime: string }> = [
    { startTime, endTime },
  ];
  const otherMidi = book.findWorked(employeeId, dateIso, "MIDI");
  const otherSoir = book.findWorked(employeeId, dateIso, "SOIR");
  if (otherMidi) dayShifts.push(otherMidi);
  if (otherSoir) dayShifts.push(otherSoir);
  return (
    calculateDailyAmplitudeHours(dayShifts) > db.settings.maxDailyAmplitudeHours
  );
}

function violatesDailyRestRule(
  db: Database,
  book: ShiftBook,
  employeeId: string,
  dObj: DateInfo,
  service: ServiceType,
  startTime: string,
  endTime: string,
): boolean {
  if (!db.settings.enableDailyRestRule) return false;
  const minRestMinutes = db.settings.minDailyRestHours * 60;

  if (service === "MIDI") {
    const prevDateIso = formatDateISO(addDays(dObj.date, -1));
    const prevSoir = book.findWorked(employeeId, prevDateIso, "SOIR");
    if (
      prevSoir &&
      calculateRestMinutesBetweenShifts(
        prevSoir.startTime,
        prevSoir.endTime,
        startTime,
      ) < minRestMinutes
    ) {
      return true;
    }
  }

  if (service === "SOIR") {
    const nextDateIso = formatDateISO(addDays(dObj.date, 1));
    const nextMidi = book.findWorked(employeeId, nextDateIso, "MIDI");
    if (
      nextMidi &&
      calculateRestMinutesBetweenShifts(
        startTime,
        endTime,
        nextMidi.startTime,
      ) < minRestMinutes
    ) {
      return true;
    }
  }

  return false;
}

function canEmployeeWorkSlotBase(
  db: Database,
  book: ShiftBook,
  emp: Employee,
  dObj: DateInfo,
  service: ServiceType,
  roleId: string,
  startTime: string,
  endTime: string,
  slotDur: number,
): boolean {
  if (book.isBooked(emp.id, dObj.iso, service)) return false;
  if (
    isEmployeeBlockedOnSlot(
      db.absences,
      emp.id,
      dObj.iso,
      dObj.dayOfWeek,
      emp.fixedSchedule,
      service,
    )
  ) {
    return false;
  }
  if (!emp.skills.some((sk) => sk.roleId === roleId)) return false;
  if (book.dailyHours(emp.id, dObj.iso) + slotDur > emp.maxHoursPerDay) {
    return false;
  }
  if (
    violatesDailyRestRule(db, book, emp.id, dObj, service, startTime, endTime)
  ) {
    return false;
  }
  if (
    violatesDailyAmplitudeRule(db, book, emp.id, dObj.iso, startTime, endTime)
  ) {
    return false;
  }
  return true;
}

function buildWorkedSlotIndices(
  book: ShiftBook,
  employeeId: string,
  weekDates: DateInfo[],
  activeServices: ServiceType[],
  getHalfDayConfig: HalfDayConfigGetter,
  extraSlotIndex?: number,
): Set<number> {
  const workedIndices = new Set<number>();
  if (extraSlotIndex !== undefined) {
    workedIndices.add(extraSlotIndex);
  }
  let idx = 0;
  for (const wd of weekDates) {
    for (const wsrv of activeServices) {
      const wcfg = getHalfDayConfig(wd.dayOfWeek, wsrv);
      if (wcfg.isOpen) {
        if (book.findWorked(employeeId, wd.iso, wsrv)) workedIndices.add(idx);
      }
      idx++;
    }
  }
  return workedIndices;
}

function canSatisfyRestConstraint(
  book: ShiftBook,
  employeeId: string,
  weekDates: DateInfo[],
  activeServices: ServiceType[],
  getHalfDayConfig: HalfDayConfigGetter,
  totalSlots: number,
  requiredRestUnits: number,
  requireConsecutive: boolean,
  candidateSlotIndex: number,
): boolean {
  if (requiredRestUnits <= 0) return true;
  const workedIndices = buildWorkedSlotIndices(
    book,
    employeeId,
    weekDates,
    activeServices,
    getHalfDayConfig,
    candidateSlotIndex,
  );
  if (totalSlots - workedIndices.size < requiredRestUnits) {
    return false;
  }
  if (requireConsecutive) {
    const longestRun = getLongestConsecutiveRestUnits(
      totalSlots,
      workedIndices,
    );
    if (longestRun < requiredRestUnits) {
      return false;
    }
  }
  return true;
}

/**
 * Selects one contiguous rest window of length `requiredRestUnits` per CONTRACT employee.
 * Closed slots (`!cfg.isOpen`), existing non-WORKED shifts (REST/CP/AM), absences, and fixed rest days
 * are treated as rest and actively integrated into the consecutive rest block.
 * Windows are spread across the week to avoid putting everyone off on the same peak service.
 */
function planConsecutiveRestBlocks(
  db: Database,
  contracted: Employee[],
  existingShifts: Shift[],
  weekDates: DateInfo[],
  activeServices: ServiceType[],
  getHalfDayConfig: HalfDayConfigGetter,
  requiredRestUnits: number,
): Map<string, Set<number>> {
  const reserved = new Map<string, Set<number>>();
  const totalSlots = weekDates.length * activeServices.length;
  if (
    !db.settings.requireConsecutiveRestDays ||
    requiredRestUnits <= 0 ||
    requiredRestUnits > totalSlots
  ) {
    return reserved;
  }

  // Precompute slot metadata
  const slotMeta: Array<{
    dObj: DateInfo;
    srv: ServiceType;
    cfg: HalfDayConfig;
    isClosed: boolean;
  }> = [];
  for (const dObj of weekDates) {
    for (const srv of activeServices) {
      const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
      slotMeta.push({ dObj, srv, cfg, isClosed: !cfg.isOpen });
    }
  }

  // Slots already holding a non-WORKED shift (REST/CP/AM), keyed by employee/date/service
  const nonWorkedKeys = new Set<string>();
  for (const s of existingShifts) {
    if (s.status !== "WORKED") {
      nonWorkedKeys.add(employeeSlotKey(s.employeeId, s.date, s.service));
    }
  }

  // Precompute availability matrix for each contract employee
  const unavailableByEmp = new Map<string, boolean[]>();
  const manualBlockedByEmp = new Map<string, boolean[]>();
  for (const emp of contracted) {
    const unavail: boolean[] = [];
    const manualBlocked: boolean[] = [];
    for (let i = 0; i < totalSlots; i++) {
      const meta = slotMeta[i];
      const hasNonWorkedShift = nonWorkedKeys.has(
        employeeSlotKey(emp.id, meta.dObj.iso, meta.srv),
      );
      const isBlocked = isEmployeeBlockedOnSlot(
        db.absences,
        emp.id,
        meta.dObj.iso,
        meta.dObj.dayOfWeek,
        emp.fixedSchedule,
        meta.srv,
      );
      manualBlocked.push(hasNonWorkedShift || isBlocked);
      unavail.push(meta.isClosed || hasNonWorkedShift || isBlocked);
    }
    unavailableByEmp.set(emp.id, unavail);
    manualBlockedByEmp.set(emp.id, manualBlocked);
  }

  // Track how many contract employees with each role have reserved each slot
  const roleReservedCount: Record<string, number[]> = {};
  for (const role of db.roles) {
    roleReservedCount[role.id] = Array<number>(totalSlots).fill(0);
  }
  const totalReservedCount = Array<number>(totalSlots).fill(0);

  // Order employees: those with manual blocks/absences first, then larger contracts, then fewer skills
  const ordered = [...contracted].sort((a, b) => {
    const aManual = manualBlockedByEmp.get(a.id)?.filter(Boolean).length ?? 0;
    const bManual = manualBlockedByEmp.get(b.id)?.filter(Boolean).length ?? 0;
    if (aManual !== bManual) return bManual - aManual;
    const targetDiff = getContractTarget(b) - getContractTarget(a);
    if (targetDiff !== 0) return targetDiff;
    return a.skills.length - b.skills.length;
  });

  const maxStart = totalSlots - requiredRestUnits;

  // Average duration of open slots is independent of the employee
  const openDurs = slotMeta
    .filter((m) => !m.isClosed)
    .map((m) => getEffectiveSlotHours(db, m.cfg));
  const avgOpenDur =
    openDurs.length === 0
      ? 5
      : openDurs.reduce((sum, d) => sum + d, 0) / openDurs.length;

  // Number of contract employees able to cover each role on each slot
  const eligibleByRole = new Map<string, number[]>();
  for (const role of db.roles) {
    const counts = Array<number>(totalSlots).fill(0);
    for (const other of contracted) {
      if (!other.skills.some((osk) => osk.roleId === role.id)) continue;
      const otherUnavail = unavailableByEmp.get(other.id);
      for (let i = 0; i < totalSlots; i++) {
        if (!(otherUnavail?.[i] ?? false)) counts[i]++;
      }
    }
    eligibleByRole.set(role.id, counts);
  }

  for (const emp of ordered) {
    const unavail = unavailableByEmp.get(emp.id) ?? [];
    const manualBlocked = manualBlockedByEmp.get(emp.id) ?? [];

    // Estimate how many open slots this employee needs to hit their contract
    const neededOpenSlots = Math.ceil(getContractTarget(emp) / avgOpenDur);

    let bestStart = 0;
    let bestScore = Number.POSITIVE_INFINITY;

    for (let start = 0; start <= maxStart; start++) {
      let openSlotsInWindow = 0;
      let manualBlockedInWindow = 0;
      let closedInWindow = 0;
      let roleConflictPenalty = 0;
      let demandPenalty = 0;
      let openSlotsOutsideWindow = 0;

      for (let i = 0; i < totalSlots; i++) {
        const inWindow = i >= start && i < start + requiredRestUnits;
        if (!inWindow) {
          if (!unavail[i]) openSlotsOutsideWindow++;
          continue;
        }

        const meta = slotMeta[i];
        if (manualBlocked[i]) {
          manualBlockedInWindow++;
        } else if (meta.isClosed) {
          closedInWindow++;
        } else {
          openSlotsInWindow++;
          // Demand and overlap penalty weighted by employee's skill priorities
          for (const sk of emp.skills) {
            const needed = meta.cfg.requiredHeadcount[sk.roleId] ?? 0;
            if (needed <= 0) continue;
            const priorityWeight = 1 / sk.priority;
            const alreadyReservedForRole =
              roleReservedCount[sk.roleId]?.[i] ?? 0;
            const eligibleForRole = eligibleByRole.get(sk.roleId)?.[i] ?? 0;
            const remainingAvailable = eligibleForRole - alreadyReservedForRole;

            demandPenalty += needed * priorityWeight * 1.5;
            roleConflictPenalty += alreadyReservedForRole * priorityWeight * 12;
            // Heavy penalty if putting this employee off risks leaving the slot understaffed
            if (remainingAvailable <= needed) {
              roleConflictPenalty += 40 * priorityWeight;
            }
          }
          // Light spread penalty across the whole team
          roleConflictPenalty += totalReservedCount[i] * 2;
        }
      }

      // Strongly penalize windows that wouldn't leave enough open slots to reach contract hours
      const capacityShortfall = Math.max(
        0,
        neededOpenSlots - openSlotsOutsideWindow,
      );

      // Lower score is better:
      // - Reuse manual blocks/absences first (huge bonus)
      // - Reuse closed slots (strong bonus, naturally integrated into consecutive rest!)
      // - Avoid understaffing and high-demand/already-reserved slots
      const score =
        capacityShortfall * 80 +
        roleConflictPenalty +
        demandPenalty +
        openSlotsInWindow * 6 -
        manualBlockedInWindow * 120 -
        closedInWindow * 25;

      if (score < bestScore) {
        bestScore = score;
        bestStart = start;
      }
    }

    const windowSet = new Set<number>();
    for (let i = bestStart; i < bestStart + requiredRestUnits; i++) {
      windowSet.add(i);
      totalReservedCount[i]++;
      for (const sk of emp.skills) {
        if (roleReservedCount[sk.roleId]) {
          roleReservedCount[sk.roleId][i]++;
        }
      }
    }
    reserved.set(emp.id, windowSet);
  }

  return reserved;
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

export function autoPlanWeekWithSummary(
  db: Database,
  activeMonday: Date,
  weekDates: DateInfo[],
  activeServices: ServiceType[],
  getHalfDayConfig: HalfDayConfigGetter,
  getExpectedSlots?: ExpectedSlotsGetter,
): AutoPlanResult {
  const weekDateSet = new Set(weekDates.map((d) => d.iso));
  const wk = formatDateISO(activeMonday);
  // Keep other weeks + non-WORKED shifts (REST/CP/AM) + locked shifts on the active week
  const keptShifts: Shift[] = db.shifts.filter(
    (s) =>
      !weekDateSet.has(s.date) || s.status !== "WORKED" || s.isLocked === true,
  );

  // Auto-inject fixed schedules for active employees who opted in
  const autoApplyEmpIds = db.employees
    .filter(
      (e) =>
        e.active &&
        e.fixedSchedule?.autoApplyOnAutoSchedule &&
        e.fixedSchedule.shifts.length > 0,
    )
    .map((e) => e.id);

  let injectedFixedCount = 0;
  let skippedFixedConflicts = 0;
  if (autoApplyEmpIds.length > 0) {
    const fixedPreview = previewFixedScheduleApplication({
      db: { ...db, shifts: keptShifts },
      employeeIds: autoApplyEmpIds,
      weekDates,
      activeMonday,
      activeServices,
      getHalfDayConfig,
      lockAppliedShifts: true,
      skipExistingSlots: true,
    });
    if (fixedPreview.toInsert.length > 0) {
      keptShifts.push(...fixedPreview.toInsert);
      injectedFixedCount = fixedPreview.toInsert.length;
    }
    skippedFixedConflicts = fixedPreview.conflicts.length;
  }
  const contracted = db.employees.filter(
    (e) => e.active && e.status === "CONTRACT",
  );
  const extras = db.employees.filter((e) => e.active && e.status === "EXTRA");

  const totalSlots = weekDates.length * activeServices.length;
  const requiredRestUnits = getRequiredRestUnits(
    db.settings.minWeeklyRestDays,
    db.settings.operationMode,
    totalSlots,
  );
  const requireConsecutive = db.settings.requireConsecutiveRestDays;

  // Phase 1: Explicitly choose consecutive rest blocks for each CONTRACT employee,
  // integrating closed slots (`!cfg.isOpen`), existing REST/CP/AM shifts, and absences.
  const reservedRestSlots = planConsecutiveRestBlocks(
    db,
    contracted,
    keptShifts,
    weekDates,
    activeServices,
    getHalfDayConfig,
    requiredRestUnits,
  );

  const book = new ShiftBook(keptShifts, weekDateSet, (s) =>
    getEffectiveShiftHours(db, s),
  );
  const contractedById = new Map(contracted.map((e) => [e.id, e]));

  // Build flat list of open slot-role requirements
  const requirements: SlotRequirement[] = [];
  for (let dayIdx = 0; dayIdx < weekDates.length; dayIdx++) {
    const dObj = weekDates[dayIdx];
    for (let srvIdx = 0; srvIdx < activeServices.length; srvIdx++) {
      const srv = activeServices[srvIdx];
      const slotIndex = dayIdx * activeServices.length + srvIdx;
      const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
      if (!cfg.isOpen) continue;
      const dur = getEffectiveSlotHours(db, cfg);

      for (const role of db.roles) {
        const needed = cfg.requiredHeadcount[role.id] ?? 0;
        if (needed <= 0) continue;
        requirements.push({
          dayIdx,
          dObj,
          srv,
          srvIdx,
          slotIndex,
          cfg,
          dur,
          role,
          needed,
        });
      }
    }
  }

  // Sort requirements by role scarcity (fewest capable contract employees first),
  // then role sortOrder, then chronological order.
  const sortedRequirements = [...requirements].sort((a, b) => {
    const aCap = contracted.filter((e) =>
      e.skills.some((sk) => sk.roleId === a.role.id),
    ).length;
    const bCap = contracted.filter((e) =>
      e.skills.some((sk) => sk.roleId === b.role.id),
    ).length;
    if (aCap !== bCap) return aCap - bCap;
    if (a.role.sortOrder !== b.role.sortOrder) {
      return a.role.sortOrder - b.role.sortOrder;
    }
    if (a.dayIdx !== b.dayIdx) return a.dayIdx - b.dayIdx;
    return a.srvIdx - b.srvIdx;
  });

  const canAssignEmployee = (
    emp: Employee,
    req: SlotRequirement,
    isExtra: boolean,
    allowContractTopUp: boolean,
    ignoreReservedRest = false,
  ): boolean => {
    if (
      !canEmployeeWorkSlotBase(
        db,
        book,
        emp,
        req.dObj,
        req.srv,
        req.role.id,
        req.cfg.startTime,
        req.cfg.endTime,
        req.dur,
      )
    ) {
      return false;
    }

    const currentW = book.weeklyHours(emp.id);
    if (isExtra) {
      if (currentW + req.dur > emp.maxHoursPerWeek) return false;
    } else {
      const target = getContractTarget(emp);
      if (allowContractTopUp) {
        // Only allow exceeding weeklyContractHours if strictly below target,
        // still within maxHoursPerWeek, and strictly closer to target.
        if (currentW >= target) return false;
        if (currentW + req.dur > emp.maxHoursPerWeek) return false;
        if (
          Math.abs(currentW + req.dur - target) >= Math.abs(currentW - target)
        ) {
          return false;
        }
      } else {
        if (currentW + req.dur > target) return false;
      }
    }

    if (!isExtra && requiredRestUnits > 0) {
      if (
        requireConsecutive &&
        !ignoreReservedRest &&
        reservedRestSlots.get(emp.id)?.has(req.slotIndex)
      ) {
        return false;
      }
      if (
        !canSatisfyRestConstraint(
          book,
          emp.id,
          weekDates,
          activeServices,
          getHalfDayConfig,
          totalSlots,
          requiredRestUnits,
          requireConsecutive,
          req.slotIndex,
        )
      ) {
        return false;
      }
    }

    return true;
  };

  const rankCandidate = (
    emp: Employee,
    roleId: string,
    isExtra: boolean,
  ): number => {
    const worked = book.weeklyHours(emp.id);
    const priority = getSkillPriority(emp, roleId);
    if (isExtra) {
      return priority * 1000 + worked;
    }
    const target = getContractTarget(emp);
    const completionRatio = target > 0 ? worked / target : 1;
    // Prioritize employees furthest behind their contract hours, with skill priority
    // acting as a meaningful tie-breaker without starving polyvalent staff.
    return completionRatio + (priority - 1) * 0.12;
  };

  const fillPool = (
    pool: Employee[],
    isExtra: boolean,
    allowContractTopUp: boolean,
    ignoreReservedRest = false,
  ): void => {
    for (const req of sortedRequirements) {
      let assigned = book.assignedCount(req.dObj.iso, req.srv, req.role.id);
      const expectedSlots = getExpectedSlots
        ? getExpectedSlots(
            req.dObj.iso,
            req.dObj.dayOfWeek,
            req.srv,
            req.role.id,
          )
        : [];

      while (assigned < req.needed) {
        const nextExpected = expectedSlots[assigned];
        const effectiveReq: SlotRequirement = nextExpected
          ? (() => {
              const resolved = resolveSlotTiming(req.cfg, nextExpected, db);
              return {
                ...req,
                cfg: {
                  ...req.cfg,
                  startTime: resolved.startTime,
                  endTime: resolved.endTime,
                },
                dur: resolved.dur,
              };
            })()
          : req;
        const candidates = pool
          .filter((emp) =>
            canAssignEmployee(
              emp,
              effectiveReq,
              isExtra,
              allowContractTopUp,
              ignoreReservedRest,
            ),
          )
          .sort(
            (a, b) =>
              rankCandidate(a, req.role.id, isExtra) -
              rankCandidate(b, req.role.id, isExtra),
          );

        if (candidates.length === 0) break;
        const chosen = candidates[0];
        const createdShift: Shift = {
          id: generateId(isExtra ? "sh_ext" : "sh_auto"),
          weekKey: wk,
          date: req.dObj.iso,
          service: req.srv,
          employeeId: chosen.id,
          roleId: req.role.id,
          department: req.role.department,
          startTime: effectiveReq.cfg.startTime,
          endTime: effectiveReq.cfg.endTime,
          status: "WORKED",
          isAutoFilledExtra: isExtra,
        };
        if (nextExpected?.breakMinutes !== undefined) {
          createdShift.breakMinutes = nextExpected.breakMinutes;
        }
        book.add(createdShift);
        assigned++;
      }
    }
  };

  // Phase 2a: Assign CONTRACT employees within their planned rest block & strict weeklyContractHours
  fillPool(contracted, false, false, false);

  // Phase 2b: If slots remain unfilled and some CONTRACT employees can still work without violating
  // their rest constraints (or another valid consecutive window remains), assign them strictly <= contract
  fillPool(contracted, false, false, true);

  // Phase 2c: Top-up under-target CONTRACT employees on unfilled slots when strictly closer to target
  // and still within maxHoursPerWeek (solves discrete shift-duration dead-ends like 31.5h / 35h).
  fillPool(contracted, false, true, false);
  fillPool(contracted, false, true, true);

  // Phase 3: Rebalance existing CONTRACT shifts so under-target employees can take shifts
  // from CONTRACT peers who are already comfortably ahead of their target ratio.
  const dateInfoByIso = new Map(weekDates.map((d) => [d.iso, d]));
  const slotIndexByKey = new Map<string, number>();
  for (let dayIdx = 0; dayIdx < weekDates.length; dayIdx++) {
    for (let srvIdx = 0; srvIdx < activeServices.length; srvIdx++) {
      slotIndexByKey.set(
        `${weekDates[dayIdx].iso}_${activeServices[srvIdx]}`,
        dayIdx * activeServices.length + srvIdx,
      );
    }
  }

  let improved = true;
  let guard = 0;
  while (improved && guard < 100) {
    improved = false;
    guard++;

    const underTarget = contracted
      .map((emp) => ({
        emp,
        worked: book.weeklyHours(emp.id),
        target: getContractTarget(emp),
      }))
      .filter((x) => x.target > 0 && x.worked < x.target)
      .sort((a, b) => a.worked / a.target - b.worked / b.target);

    for (const candidate of underTarget) {
      const { emp, worked, target } = candidate;
      const deficit = target - worked;

      const shiftIdx = book.shifts.findIndex((s) => {
        if (s.status !== "WORKED" || !weekDateSet.has(s.date)) return false;
        if (s.isLocked) return false;
        if (s.employeeId === emp.id) return false;
        const donor = contractedById.get(s.employeeId);
        if (!donor) return false;
        if (!emp.skills.some((sk) => sk.roleId === s.roleId)) return false;

        const dur = getEffectiveShiftHours(db, s);
        const donorWorked = book.weeklyHours(donor.id);
        const donorTarget = getContractTarget(donor);
        if (donorTarget <= 0) return false;

        // Only transfer if emp gets strictly closer to target and donor won't end up worse off
        const newEmpDist = Math.abs(worked + dur - target);
        if (newEmpDist >= deficit) return false;
        if (worked + dur > emp.maxHoursPerWeek) return false;
        const newDonorRatio = (donorWorked - dur) / donorTarget;
        const newEmpRatio = (worked + dur) / target;
        if (
          donorWorked - dur < donorTarget &&
          newDonorRatio < newEmpRatio - 0.15
        ) {
          return false;
        }
        // Only transfer if donor is strictly above target OR significantly ahead in ratio
        if (
          donorWorked <= donorTarget &&
          donorWorked / donorTarget <= worked / target + 0.2
        ) {
          return false;
        }

        const dObj = dateInfoByIso.get(s.date);
        if (!dObj) return false;
        if (
          !canEmployeeWorkSlotBase(
            db,
            book,
            emp,
            dObj,
            s.service,
            s.roleId,
            s.startTime,
            s.endTime,
            dur,
          )
        ) {
          return false;
        }
        const slotIndex = slotIndexByKey.get(`${s.date}_${s.service}`);
        if (slotIndex === undefined) return false;
        if (
          requiredRestUnits > 0 &&
          !canSatisfyRestConstraint(
            book,
            emp.id,
            weekDates,
            activeServices,
            getHalfDayConfig,
            totalSlots,
            requiredRestUnits,
            requireConsecutive,
            slotIndex,
          )
        ) {
          return false;
        }
        return true;
      });

      if (shiftIdx !== -1) {
        book.reassign(shiftIdx, emp.id);
        improved = true;
        break;
      }
    }
  }

  // Phase 4: Fill remaining unfilled slots with EXTRA employees
  fillPool(extras, true, false, true);

  return {
    shifts: book.shifts,
    injectedFixedCount,
    skippedFixedConflicts,
  };
}

export function autoPlanWeek(
  db: Database,
  activeMonday: Date,
  weekDates: DateInfo[],
  activeServices: ServiceType[],
  getHalfDayConfig: HalfDayConfigGetter,
  getExpectedSlots?: ExpectedSlotsGetter,
): Shift[] {
  return autoPlanWeekWithSummary(
    db,
    activeMonday,
    weekDates,
    activeServices,
    getHalfDayConfig,
    getExpectedSlots,
  ).shifts;
}
