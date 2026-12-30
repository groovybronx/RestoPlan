import type {
  Database,
  DateInfo,
  ExpectedShiftSlot,
  HalfDayConfig,
  PeriodMode,
  RoleStat,
  ScheduleAlert,
  ScheduleAnalytics,
  ServiceType,
  Shift,
  UnderstaffedSlot,
} from "../types";
import { getEmployeeSlotBlockReason } from "./absences";
import {
  calculateDailyAmplitudeHours,
  calculateEffectiveDurationHours,
  formatHours,
  parseISODate,
  parseTimeToMinutes,
  resolveShiftBreakMinutes,
} from "../utils/time";

export type HalfDayConfigGetter = (
  dayOfWeek: number,
  service: ServiceType,
) => HalfDayConfig;

export type ExpectedSlotsGetter = (
  dateIso: string,
  dayOfWeek: number,
  service: ServiceType,
  roleId: string,
) => ExpectedShiftSlot[];

export interface WeekRestMetrics {
  totalSlots: number;
  workedSlots: number;
  restUnits: number;
  restDays: number;
  maxConsecutiveRestUnits: number;
  maxConsecutiveRestDays: number;
  requiredRestUnits: number;
}

export function getSlotWeight(
  operationMode: Database["settings"]["operationMode"],
): number {
  return operationMode === "CONTINU" ? 1 : 0.5;
}

export function getRequiredRestUnits(
  minWeeklyRestDays: number,
  operationMode: Database["settings"]["operationMode"],
  totalSlots: number,
): number {
  if (minWeeklyRestDays <= 0) return 0;
  const weight = getSlotWeight(operationMode);
  return Math.min(totalSlots, Math.ceil(minWeeklyRestDays / weight));
}

export function getLongestConsecutiveRestUnits(
  totalSlots: number,
  workedSlotIndices: Set<number>,
): number {
  let maxRun = 0;
  let currentRun = 0;
  for (let i = 0; i < totalSlots; i++) {
    if (workedSlotIndices.has(i)) {
      currentRun = 0;
    } else {
      currentRun++;
      if (currentRun > maxRun) {
        maxRun = currentRun;
      }
    }
  }
  return maxRun;
}

export function computeEmployeeWeekRestMetrics(
  empId: string,
  weekDates: DateInfo[],
  weekShifts: Shift[],
  activeServices: ServiceType[],
  operationMode: Database["settings"]["operationMode"],
  minWeeklyRestDays: number,
  getHalfDayConfig: HalfDayConfigGetter,
): WeekRestMetrics {
  const workedKeys = new Set<string>();
  for (const s of weekShifts) {
    if (s.employeeId === empId && s.status === "WORKED") {
      workedKeys.add(`${s.date}|${s.service}`);
    }
  }
  const workedSlotIndices = new Set<number>();
  let slotIndex = 0;
  for (const dObj of weekDates) {
    for (const srv of activeServices) {
      const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
      if (cfg.isOpen && workedKeys.has(`${dObj.iso}|${srv}`)) {
        workedSlotIndices.add(slotIndex);
      }
      slotIndex++;
    }
  }
  const totalSlots = slotIndex;
  const workedSlots = workedSlotIndices.size;
  const restUnits = totalSlots - workedSlots;
  const slotWeight = getSlotWeight(operationMode);
  const maxConsecutiveRestUnits = getLongestConsecutiveRestUnits(
    totalSlots,
    workedSlotIndices,
  );
  return {
    totalSlots,
    workedSlots,
    restUnits,
    restDays: restUnits * slotWeight,
    maxConsecutiveRestUnits,
    maxConsecutiveRestDays: maxConsecutiveRestUnits * slotWeight,
    requiredRestUnits: getRequiredRestUnits(
      minWeeklyRestDays,
      operationMode,
      totalSlots,
    ),
  };
}

export interface AnalyticsInput {
  db: Database;
  periodMode: PeriodMode;
  periodDates: DateInfo[];
  periodShifts: Shift[];
  weekDates: DateInfo[];
  weekShifts: Shift[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  getExpectedSlots?: ExpectedSlotsGetter;
}

export function computeAnalytics({
  db,
  periodMode,
  periodDates,
  periodShifts,
  weekDates,
  weekShifts,
  activeServices,
  getHalfDayConfig,
  getExpectedSlots,
}: AnalyticsInput): ScheduleAnalytics {
  const dateByIso = new Map(periodDates.map((d) => [d.iso, d]));
  const employeeById = new Map(db.employees.map((e) => [e.id, e]));
  // WORKED shifts indexed once: first shift per employee/date/service, and
  // assigned head-count per date/service/role.
  const workedBySlot = new Map<string, Shift>();
  const assignedByRoleSlot = new Map<string, number>();
  for (const s of periodShifts) {
    if (s.status !== "WORKED") continue;
    const slot = `${s.employeeId}|${s.date}|${s.service}`;
    if (!workedBySlot.has(slot)) workedBySlot.set(slot, s);
    const roleSlot = `${s.date}|${s.service}|${s.roleId}`;
    assignedByRoleSlot.set(
      roleSlot,
      (assignedByRoleSlot.get(roleSlot) ?? 0) + 1,
    );
  }

  const employeeHours: Record<string, number> = {};
  const employeeDailyHours: Record<string, Record<string, number>> = {};
  const employeeRestDays: Record<string, number> = {};
  const alerts: ScheduleAlert[] = [];

  let totalPlannedHours = 0;
  let totalNeededHours = 0;
  let contractHoursPlanned = 0;
  let extraHoursPlanned = 0;

  const roleStats: Record<string, RoleStat> = {};
  for (const r of db.roles) {
    roleStats[r.id] = {
      role: r,
      neededHours: 0,
      plannedHours: 0,
      extraHours: 0,
      neededSlots: 0,
      assignedSlots: 0,
    };
  }

  for (const emp of db.employees) {
    employeeHours[emp.id] = 0;
    employeeDailyHours[emp.id] = {};
    employeeRestDays[emp.id] = 0;
  }

  // 1. Target hours across active period (net of default break when enabled)
  const defaultBreakMinutes = db.settings.enableMealBreak
    ? db.settings.defaultBreakMinutes
    : 0;
  for (const dObj of periodDates) {
    for (const srv of activeServices) {
      const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
      if (!cfg.isOpen) continue;
      const dur = calculateEffectiveDurationHours(
        cfg.startTime,
        cfg.endTime,
        defaultBreakMinutes,
      );

      for (const role of db.roles) {
        const needed = cfg.requiredHeadcount[role.id] ?? 0;
        if (needed > 0) {
          roleStats[role.id].neededSlots += needed;
          const exactSlots = getExpectedSlots
            ? getExpectedSlots(dObj.iso, dObj.dayOfWeek, srv, role.id)
            : [];
          if (exactSlots.length > 0) {
            let slotHours = 0;
            for (let i = 0; i < needed; i++) {
              const ex = exactSlots[i];
              if (ex) {
                const brk = resolveShiftBreakMinutes(
                  ex.breakMinutes,
                  db.settings.enableMealBreak,
                  db.settings.defaultBreakMinutes,
                );
                slotHours += calculateEffectiveDurationHours(
                  ex.startTime,
                  ex.endTime,
                  brk,
                );
              } else {
                slotHours += dur;
              }
            }
            roleStats[role.id].neededHours += slotHours;
            totalNeededHours += slotHours;
          } else {
            roleStats[role.id].neededHours += needed * dur;
            totalNeededHours += needed * dur;
          }
        }
      }
    }
  }

  // 2. Planned hours across active period (net of per-shift or global meal break)
  for (const shift of periodShifts) {
    if (shift.status !== "WORKED") continue;
    const dObj = dateByIso.get(shift.date);
    if (!dObj) continue;
    const cfg = getHalfDayConfig(dObj.dayOfWeek, shift.service);
    if (!cfg.isOpen) continue;

    const breakMinutes = resolveShiftBreakMinutes(
      shift.breakMinutes,
      db.settings.enableMealBreak,
      db.settings.defaultBreakMinutes,
    );
    const dur = calculateEffectiveDurationHours(
      shift.startTime,
      shift.endTime,
      breakMinutes,
    );
    const emp = employeeById.get(shift.employeeId);
    const isExtra = emp?.status === "EXTRA";

    totalPlannedHours += dur;
    if (isExtra) extraHoursPlanned += dur;
    else contractHoursPlanned += dur;

    employeeHours[shift.employeeId] =
      (employeeHours[shift.employeeId] ?? 0) + dur;
    if (!employeeDailyHours[shift.employeeId]) {
      employeeDailyHours[shift.employeeId] = {};
    }
    employeeDailyHours[shift.employeeId][shift.date] =
      (employeeDailyHours[shift.employeeId][shift.date] ?? 0) + dur;

    if (roleStats[shift.roleId]) {
      roleStats[shift.roleId].plannedHours += dur;
      roleStats[shift.roleId].assignedSlots += 1;
      if (isExtra) roleStats[shift.roleId].extraHours += dur;
    }
  }

  // 3. Rest days & HCR alerts
  const weekFactor =
    periodMode === "MONTH"
      ? periodDates.length / 7
      : periodMode === "DAY"
        ? 1 / 7
        : 1;

  for (const emp of db.employees) {
    if (!emp.active) continue;

    const restMetrics = computeEmployeeWeekRestMetrics(
      emp.id,
      weekDates,
      weekShifts,
      activeServices,
      db.settings.operationMode,
      db.settings.minWeeklyRestDays,
      getHalfDayConfig,
    );
    const restDaysWeek = restMetrics.restDays;
    employeeRestDays[emp.id] = restDaysWeek;

    if (emp.status === "CONTRACT" && periodMode === "WEEK") {
      if (restDaysWeek < db.settings.minWeeklyRestDays) {
        alerts.push({
          id: `rest_w_${emp.id}`,
          severity: "WARNING",
          employeeId: emp.id,
          message: `${emp.firstName} ${emp.lastName} : ${restDaysWeek}j de repos (min. requis : ${db.settings.minWeeklyRestDays}j).`,
        });
      } else if (
        db.settings.requireConsecutiveRestDays &&
        restMetrics.maxConsecutiveRestUnits < restMetrics.requiredRestUnits
      ) {
        alerts.push({
          id: `rest_consec_${emp.id}`,
          severity: "WARNING",
          employeeId: emp.id,
          message: `${emp.firstName} ${emp.lastName} : ${restMetrics.maxConsecutiveRestDays}j de repos consécutifs max (min. requis : ${db.settings.minWeeklyRestDays}j consécutifs).`,
        });
      }

      const totalH = employeeHours[emp.id] ?? 0;
      if (totalH > emp.maxHoursPerWeek) {
        alerts.push({
          id: `max_w_${emp.id}`,
          severity: "ERROR",
          employeeId: emp.id,
          message: `${emp.firstName} ${emp.lastName} : ${formatHours(totalH)} > plafond fiche (${emp.maxHoursPerWeek}h).`,
        });
      } else if (emp.weeklyContractHours && totalH > emp.weeklyContractHours) {
        alerts.push({
          id: `contract_${emp.id}`,
          severity: "WARNING",
          employeeId: emp.id,
          message: `${emp.firstName} ${emp.lastName} : +${formatHours(totalH - emp.weeklyContractHours)} au-dessus du contrat (${emp.weeklyContractHours}h).`,
        });
      }
    }

    for (const [dateIso, dayH] of Object.entries(
      employeeDailyHours[emp.id] ?? {},
    )) {
      if (dayH > emp.maxHoursPerDay) {
        const d = parseISODate(dateIso);
        const dayText = d.toLocaleDateString("fr-FR", {
          weekday: "short",
          day: "2-digit",
          month: "2-digit",
        });
        alerts.push({
          id: `max_d_${emp.id}_${dateIso}`,
          severity: "ERROR",
          employeeId: emp.id,
          date: dateIso,
          message: `${emp.firstName} ${emp.lastName} (${dayText}) : ${formatHours(dayH)} > plafond jour (${emp.maxHoursPerDay}h).`,
        });
      }
    }
  }

  // 4. Daily rest rule (configurable minDailyRestHours)
  if (db.settings.enableDailyRestRule) {
    for (const emp of db.employees) {
      for (let i = 0; i < periodDates.length - 1; i++) {
        const cur = periodDates[i];
        const next = periodDates[i + 1];
        const soirShift = workedBySlot.get(`${emp.id}|${cur.iso}|SOIR`);
        const nextMidiShift = workedBySlot.get(`${emp.id}|${next.iso}|MIDI`);
        if (soirShift && nextMidiShift) {
          const endMin = parseTimeToMinutes(soirShift.endTime);
          const normalizedEnd =
            endMin <= parseTimeToMinutes(soirShift.startTime)
              ? endMin + 1440
              : endMin;
          const nextStart = parseTimeToMinutes(nextMidiShift.startTime) + 1440;
          const restHours = (nextStart - normalizedEnd) / 60;
          if (restHours < db.settings.minDailyRestHours) {
            alerts.push({
              id: `rest_d_${emp.id}_${cur.iso}`,
              severity: "ERROR",
              employeeId: emp.id,
              date: next.iso,
              message: `${emp.firstName} ${emp.lastName} : ${formatHours(restHours)} de repos entre ${cur.short} soir et ${next.short} midi (min. ${db.settings.minDailyRestHours}h).`,
            });
          }
        }
      }
    }
  }

  // 4b. Daily amplitude rule (configurable maxDailyAmplitudeHours, breaks/splits included)
  if (db.settings.enableDailyAmplitudeRule) {
    const workedByEmpDate = new Map<string, Shift[]>();
    for (const shift of periodShifts) {
      if (shift.status !== "WORKED") continue;
      const dObj = dateByIso.get(shift.date);
      if (!dObj) continue;
      const key = `${shift.employeeId}|${shift.date}`;
      const list = workedByEmpDate.get(key) ?? [];
      list.push(shift);
      workedByEmpDate.set(key, list);
    }

    for (const [key, dayShifts] of workedByEmpDate.entries()) {
      const [empId, dateIso] = key.split("|");
      const amplitude = calculateDailyAmplitudeHours(dayShifts);
      if (amplitude > db.settings.maxDailyAmplitudeHours) {
        const emp = employeeById.get(empId);
        const empLabel = emp ? `${emp.firstName} ${emp.lastName}` : empId;
        const d = parseISODate(dateIso);
        const dayText = d.toLocaleDateString("fr-FR", {
          weekday: "short",
          day: "2-digit",
          month: "2-digit",
        });
        alerts.push({
          id: `amp_d_${empId}_${dateIso}`,
          severity: "ERROR",
          employeeId: empId,
          date: dateIso,
          message: `${empLabel} (${dayText}) : amplitude ${formatHours(amplitude)} > max. ${db.settings.maxDailyAmplitudeHours}h.`,
        });
      }
    }
  }

  // 5. Absence & fixed rest day conflicts on WORKED shifts
  for (const shift of periodShifts) {
    if (shift.status !== "WORKED") continue;
    const dObj = dateByIso.get(shift.date);
    if (!dObj) continue;
    const emp = employeeById.get(shift.employeeId);
    const block = getEmployeeSlotBlockReason(
      db.absences,
      shift.employeeId,
      shift.date,
      dObj.dayOfWeek,
      emp?.fixedRestDays,
    );
    if (!block) continue;
    const empLabel = emp
      ? `${emp.firstName} ${emp.lastName}`
      : shift.employeeId;
    const serviceLabel = shift.service === "MIDI" ? "midi" : "soir";
    alerts.push({
      id: `absence_conflict_${shift.id}`,
      severity: "ERROR",
      employeeId: shift.employeeId,
      date: shift.date,
      service: shift.service,
      message: `${empLabel} (${dObj.short} ${dObj.dayNum} ${serviceLabel}) : shift planifié pendant ${block.detail}.`,
    });
  }

  // 6. Understaffed slots across period
  const understaffedSlots: UnderstaffedSlot[] = [];
  for (const dObj of periodDates) {
    for (const srv of activeServices) {
      const cfg = getHalfDayConfig(dObj.dayOfWeek, srv);
      if (!cfg.isOpen) continue;

      for (const role of db.roles) {
        const needed = cfg.requiredHeadcount[role.id] ?? 0;
        if (needed <= 0) continue;

        const assigned =
          assignedByRoleSlot.get(`${dObj.iso}|${srv}|${role.id}`) ?? 0;

        if (assigned < needed) {
          const missing = needed - assigned;
          let expectedShifts: ExpectedShiftSlot[] | undefined;
          if (getExpectedSlots) {
            const allExpected = getExpectedSlots(
              dObj.iso,
              dObj.dayOfWeek,
              srv,
              role.id,
            );
            if (allExpected.length > 0) {
              const remaining = [...allExpected];
              const matchingAssigned = periodShifts.filter(
                (s) =>
                  s.status === "WORKED" &&
                  s.date === dObj.iso &&
                  s.service === srv &&
                  s.roleId === role.id,
              );
              for (const s of matchingAssigned) {
                const exactIdx = remaining.findIndex(
                  (r) => r.startTime === s.startTime && r.endTime === s.endTime,
                );
                if (exactIdx >= 0) remaining.splice(exactIdx, 1);
                else if (remaining.length > 0) remaining.shift();
              }
              expectedShifts = remaining.slice(0, missing);
            }
          }
          understaffedSlots.push({
            dateIso: dObj.iso,
            service: srv,
            roleId: role.id,
            needed,
            assigned,
            missing,
            ...(expectedShifts && expectedShifts.length > 0
              ? { expectedShifts }
              : {}),
          });
          if (periodMode === "WEEK") {
            const serviceLabel =
              srv === "MIDI"
                ? db.settings.operationMode === "CONTINU"
                  ? "Continu"
                  : "Midi"
                : "Soir";
            alerts.push({
              id: `under_${dObj.iso}_${srv}_${role.id}`,
              severity: "WARNING",
              date: dObj.iso,
              service: srv,
              roleId: role.id,
              message: `${dObj.short} ${dObj.dayNum} ${serviceLabel} — ${role.name} : ${assigned}/${needed} (manque ${missing}).`,
            });
          }
        }
      }
    }
  }

  const totalContractHours = db.employees
    .filter((e) => e.active && e.status === "CONTRACT")
    .reduce((sum, e) => sum + (e.weeklyContractHours ?? 0) * weekFactor, 0);

  const coverageRate =
    totalNeededHours > 0
      ? Math.round((totalPlannedHours / totalNeededHours) * 100)
      : 100;

  return {
    employeeHours,
    employeeDailyHours,
    employeeRestDays,
    roleStats,
    alerts,
    understaffedSlots,
    totalPlannedHours,
    totalNeededHours,
    contractHoursPlanned,
    extraHoursPlanned,
    totalContractHours: Math.round(totalContractHours * 10) / 10,
    coverageRate,
    weekFactor,
  };
}
