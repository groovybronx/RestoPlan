import type {
  Database,
  DateInfo,
  Employee,
  HalfDayConfig,
  Role,
  ServiceType,
  Shift,
} from "../types";
import { formatDateISO, generateId } from "../utils/time";
import {
  type ExpectedSlotsGetter,
  getRequiredRestUnits,
  type HalfDayConfigGetter,
} from "./analytics";
import { previewFixedScheduleApplication } from "./fixedSchedule";
import {
  type CopyWeekResult,
  copyPreviousWeekShifts,
  type FillExtrasResult,
  fillGapsWithExtras,
} from "./scheduler/operations";
import {
  canSatisfyRestConstraint,
  planConsecutiveRestBlocks,
} from "./scheduler/restBlocks";
import {
  canEmployeeWorkSlotBase,
  getContractTarget,
  getEffectiveShiftHours,
  getEffectiveSlotHours,
  getSkillPriority,
  resolveSlotTiming,
} from "./scheduler/rules";
import { ShiftBook } from "./shiftBook";

export { copyPreviousWeekShifts, fillGapsWithExtras };
export type { CopyWeekResult, FillExtrasResult };

export interface AutoPlanResult {
  shifts: Shift[];
  injectedFixedCount: number;
  skippedFixedConflicts: number;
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
