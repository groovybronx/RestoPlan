import type {
  Database,
  DateInfo,
  Employee,
  HalfDayConfig,
  ServiceType,
  Shift,
} from "../../types";
import { employeeSlotKey } from "../../utils/keys";
import { isEmployeeBlockedOnSlot } from "../absences";
import {
  getLongestConsecutiveRestUnits,
  type HalfDayConfigGetter,
} from "../analytics";
import { ShiftBook } from "../shiftBook";
import { getContractTarget, getEffectiveSlotHours } from "./rules";

export function buildWorkedSlotIndices(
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

export function canSatisfyRestConstraint(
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
export function planConsecutiveRestBlocks(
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
