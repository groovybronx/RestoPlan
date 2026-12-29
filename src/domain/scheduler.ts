import type {
  Database,
  DateInfo,
  Employee,
  HalfDayConfig,
  Role,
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
  parseTimeToMinutes,
} from "../utils/time";
import { isEmployeeBlockedOnSlot } from "./absences";
import {
  getLongestConsecutiveRestUnits,
  getRequiredRestUnits,
  type HalfDayConfigGetter,
} from "./analytics";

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

function getContractTarget(emp: Employee): number {
  return emp.weeklyContractHours && emp.weeklyContractHours > 0
    ? emp.weeklyContractHours
    : emp.maxHoursPerWeek;
}

function getRestMinutesBetweenSoirAndMidi(
  soirStart: string,
  soirEnd: string,
  nextMidiStart: string,
): number {
  const startMin = parseTimeToMinutes(soirStart);
  const endMin = parseTimeToMinutes(soirEnd);
  const normalizedEnd = endMin <= startMin ? endMin + 1440 : endMin;
  const nextStart = parseTimeToMinutes(nextMidiStart) + 1440;
  return nextStart - normalizedEnd;
}

function violatesDailyRestRule(
  db: Database,
  shifts: Shift[],
  employeeId: string,
  dObj: DateInfo,
  service: ServiceType,
  startTime: string,
  endTime: string,
  excludeShiftId?: string,
): boolean {
  if (!db.settings.enableDailyRestRule) return false;
  const minRestMinutes = db.settings.minDailyRestHours * 60;

  if (service === "MIDI") {
    const prevDateIso = formatDateISO(addDays(dObj.date, -1));
    const prevSoir = shifts.find(
      (s) =>
        s.id !== excludeShiftId &&
        s.employeeId === employeeId &&
        s.date === prevDateIso &&
        s.service === "SOIR" &&
        s.status === "WORKED",
    );
    if (
      prevSoir &&
      getRestMinutesBetweenSoirAndMidi(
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
    const nextMidi = shifts.find(
      (s) =>
        s.id !== excludeShiftId &&
        s.employeeId === employeeId &&
        s.date === nextDateIso &&
        s.service === "MIDI" &&
        s.status === "WORKED",
    );
    if (
      nextMidi &&
      getRestMinutesBetweenSoirAndMidi(startTime, endTime, nextMidi.startTime) <
        minRestMinutes
    ) {
      return true;
    }
  }

  return false;
}

function buildWorkedSlotIndices(
  shifts: Shift[],
  employeeId: string,
  weekDates: DateInfo[],
  activeServices: ServiceType[],
  getHalfDayConfig: HalfDayConfigGetter,
  extraSlotIndex?: number,
  excludeShiftId?: string,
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
        const hasWork = shifts.some(
          (s) =>
            s.id !== excludeShiftId &&
            s.employeeId === employeeId &&
            s.date === wd.iso &&
            s.service === wsrv &&
            s.status === "WORKED",
        );
        if (hasWork) workedIndices.add(idx);
      }
      idx++;
    }
  }
  return workedIndices;
}

function canSatisfyRestConstraint(
  shifts: Shift[],
  employeeId: string,
  weekDates: DateInfo[],
  activeServices: ServiceType[],
  getHalfDayConfig: HalfDayConfigGetter,
  totalSlots: number,
  requiredRestUnits: number,
  requireConsecutive: boolean,
  candidateSlotIndex: number,
  excludeShiftId?: string,
): boolean {
  if (requiredRestUnits <= 0) return true;
  const workedIndices = buildWorkedSlotIndices(
    shifts,
    employeeId,
    weekDates,
    activeServices,
    getHalfDayConfig,
    candidateSlotIndex,
    excludeShiftId,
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
 * Closed slots (`!cfg.isOpen`), existing non-WORKED shifts (REST/CP/AM), and absences/unavailabilities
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

  // Precompute availability matrix for each contract employee
  const unavailableByEmp = new Map<string, boolean[]>();
  const manualBlockedByEmp = new Map<string, boolean[]>();
  for (const emp of contracted) {
    const unavail: boolean[] = [];
    const manualBlocked: boolean[] = [];
    for (let i = 0; i < totalSlots; i++) {
      const meta = slotMeta[i];
      const hasNonWorkedShift = existingShifts.some(
        (s) =>
          s.employeeId === emp.id &&
          s.date === meta.dObj.iso &&
          s.service === meta.srv &&
          s.status !== "WORKED",
      );
      const isBlocked = isEmployeeBlockedOnSlot(
        db.absences,
        db.unavailabilities,
        emp.id,
        meta.dObj.iso,
        meta.dObj.dayOfWeek,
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

  for (const emp of ordered) {
    const unavail = unavailableByEmp.get(emp.id) ?? [];
    const manualBlocked = manualBlockedByEmp.get(emp.id) ?? [];

    // Estimate how many open slots this employee needs to hit their contract
    const avgOpenDur = (() => {
      const openDurs = slotMeta
        .filter((m) => !m.isClosed)
        .map((m) => calculateDurationHours(m.cfg.startTime, m.cfg.endTime));
      if (openDurs.length === 0) return 5;
      return openDurs.reduce((s, d) => s + d, 0) / openDurs.length;
    })();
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
            const eligibleForRole = contracted.filter(
              (other) =>
                other.skills.some((osk) => osk.roleId === sk.roleId) &&
                !(unavailableByEmp.get(other.id)?.[i] ?? false),
            ).length;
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
              if (
                getEmpDailyHours(newShifts, emp.id, dObj.iso) + dur >
                emp.maxHoursPerDay
              ) {
                return false;
              }
              if (
                violatesDailyRestRule(
                  db,
                  newShifts,
                  emp.id,
                  dObj,
                  srv,
                  cfg.startTime,
                  cfg.endTime,
                )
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
    newShifts,
    weekDates,
    activeServices,
    getHalfDayConfig,
    requiredRestUnits,
  );

  // Build flat list of open slot-role requirements
  const requirements: SlotRequirement[] = [];
  for (let dayIdx = 0; dayIdx < weekDates.length; dayIdx++) {
    const dObj = weekDates[dayIdx];
    for (let srvIdx = 0; srvIdx < activeServices.length; srvIdx++) {
      const srv = activeServices[srvIdx];
      const slotIndex = dayIdx * activeServices.length + srvIdx;
      const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
      if (!cfg.isOpen) continue;
      const dur = calculateDurationHours(cfg.startTime, cfg.endTime);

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
    const alreadyBooked = newShifts.some(
      (s) =>
        s.employeeId === emp.id &&
        s.date === req.dObj.iso &&
        s.service === req.srv,
    );
    if (alreadyBooked) return false;
    if (
      isEmployeeBlockedOnSlot(
        db.absences,
        db.unavailabilities,
        emp.id,
        req.dObj.iso,
        req.dObj.dayOfWeek,
        req.srv,
      )
    ) {
      return false;
    }
    if (!emp.skills.some((sk) => sk.roleId === req.role.id)) return false;

    const currentW = getEmpWeeklyHours(newShifts, emp.id, weekDateSet);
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

    if (
      getEmpDailyHours(newShifts, emp.id, req.dObj.iso) + req.dur >
      emp.maxHoursPerDay
    ) {
      return false;
    }

    if (
      violatesDailyRestRule(
        db,
        newShifts,
        emp.id,
        req.dObj,
        req.srv,
        req.cfg.startTime,
        req.cfg.endTime,
      )
    ) {
      return false;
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
          newShifts,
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
    const worked = getEmpWeeklyHours(newShifts, emp.id, weekDateSet);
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
      let assigned = newShifts.filter(
        (s) =>
          s.date === req.dObj.iso &&
          s.service === req.srv &&
          s.roleId === req.role.id &&
          s.status === "WORKED",
      ).length;

      while (assigned < req.needed) {
        const candidates = pool
          .filter((emp) =>
            canAssignEmployee(
              emp,
              req,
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
        newShifts.push({
          id: generateId(isExtra ? "sh_ext" : "sh_auto"),
          weekKey: wk,
          date: req.dObj.iso,
          service: req.srv,
          employeeId: chosen.id,
          roleId: req.role.id,
          department: req.role.department,
          startTime: req.cfg.startTime,
          endTime: req.cfg.endTime,
          status: "WORKED",
          isAutoFilledExtra: isExtra,
        });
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
        worked: getEmpWeeklyHours(newShifts, emp.id, weekDateSet),
        target: getContractTarget(emp),
      }))
      .filter((x) => x.worked < x.target)
      .sort((a, b) => a.worked / a.target - b.worked / b.target);

    for (const candidate of underTarget) {
      const { emp, worked, target } = candidate;
      const deficit = target - worked;

      const shiftIdx = newShifts.findIndex((s) => {
        if (s.status !== "WORKED" || !weekDateSet.has(s.date)) return false;
        if (s.employeeId === emp.id) return false;
        const donor = contracted.find((c) => c.id === s.employeeId);
        if (!donor) return false;
        if (!emp.skills.some((sk) => sk.roleId === s.roleId)) return false;

        const dur = calculateDurationHours(s.startTime, s.endTime);
        const donorWorked = getEmpWeeklyHours(newShifts, donor.id, weekDateSet);
        const donorTarget = getContractTarget(donor);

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
          newShifts.some(
            (o) =>
              o.employeeId === emp.id &&
              o.date === s.date &&
              o.service === s.service,
          )
        ) {
          return false;
        }
        if (
          isEmployeeBlockedOnSlot(
            db.absences,
            db.unavailabilities,
            emp.id,
            s.date,
            dObj.dayOfWeek,
            s.service,
          )
        ) {
          return false;
        }
        if (
          getEmpDailyHours(newShifts, emp.id, s.date) + dur >
          emp.maxHoursPerDay
        ) {
          return false;
        }
        if (
          violatesDailyRestRule(
            db,
            newShifts,
            emp.id,
            dObj,
            s.service,
            s.startTime,
            s.endTime,
          )
        ) {
          return false;
        }
        const slotIndex = slotIndexByKey.get(`${s.date}_${s.service}`);
        if (slotIndex === undefined) return false;
        if (
          requiredRestUnits > 0 &&
          !canSatisfyRestConstraint(
            newShifts,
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
        newShifts[shiftIdx] = {
          ...newShifts[shiftIdx],
          employeeId: emp.id,
        };
        improved = true;
        break;
      }
    }
  }

  // Phase 4: Fill remaining unfilled slots with EXTRA employees
  fillPool(extras, true, false, true);

  return newShifts;
}
