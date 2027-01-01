import type { ServiceType, Shift } from "../types";
import { employeeSlotKey, roleSlotKey } from "../utils/keys";
import { calculateDurationHours } from "../utils/time";

function insertSorted(list: number[], value: number): void {
  let i = list.length;
  while (i > 0 && list[i - 1] > value) i--;
  list.splice(i, 0, value);
}

function removeValue(list: number[], value: number): void {
  const i = list.indexOf(value);
  if (i >= 0) list.splice(i, 1);
}

/**
 * Mutable, indexed view over a list of shifts used by the scheduler.
 *
 * Replaces repeated linear `filter`/`find`/`some` scans with O(1) lookups.
 * Indices are kept in array order so that sums and "first match" lookups give
 * exactly the same results as scanning the plain array.
 */
export class ShiftBook {
  readonly shifts: Shift[];
  private readonly weekDateSet: ReadonlySet<string>;
  private readonly durationFn: (shift: Shift) => number;
  private readonly durations: number[] = [];
  private readonly byEmployee = new Map<string, number[]>();
  private readonly bySlot = new Map<string, number[]>();
  private readonly assigned = new Map<string, number>();

  constructor(
    shifts: Shift[],
    weekDateSet: ReadonlySet<string>,
    durationFn?: (shift: Shift) => number,
  ) {
    this.shifts = shifts;
    this.weekDateSet = weekDateSet;
    this.durationFn =
      durationFn ?? ((s) => calculateDurationHours(s.startTime, s.endTime));
    shifts.forEach((shift, idx) => {
      this.index(shift, idx);
    });
  }

  private index(shift: Shift, idx: number): void {
    this.durations[idx] = this.durationFn(shift);
    this.attachEmployee(shift.employeeId, shift.date, shift.service, idx);
    if (shift.status === "WORKED") {
      const key = roleSlotKey(shift.date, shift.service, shift.roleId);
      this.assigned.set(key, (this.assigned.get(key) ?? 0) + 1);
    }
  }

  private attachEmployee(
    employeeId: string,
    date: string,
    service: ServiceType,
    idx: number,
  ): void {
    const empList = this.byEmployee.get(employeeId) ?? [];
    insertSorted(empList, idx);
    this.byEmployee.set(employeeId, empList);
    const key = employeeSlotKey(employeeId, date, service);
    const slotList = this.bySlot.get(key) ?? [];
    insertSorted(slotList, idx);
    this.bySlot.set(key, slotList);
  }

  add(shift: Shift): void {
    const idx = this.shifts.push(shift) - 1;
    this.index(shift, idx);
  }

  /** Moves the shift at `idx` to another employee (same slot, same role). */
  reassign(idx: number, employeeId: string): void {
    const current = this.shifts[idx];
    const oldEmpList = this.byEmployee.get(current.employeeId);
    if (oldEmpList) removeValue(oldEmpList, idx);
    const oldSlotList = this.bySlot.get(
      employeeSlotKey(current.employeeId, current.date, current.service),
    );
    if (oldSlotList) removeValue(oldSlotList, idx);
    this.shifts[idx] = { ...current, employeeId };
    this.attachEmployee(employeeId, current.date, current.service, idx);
  }

  /** Total WORKED hours of the employee over the week. */
  weeklyHours(employeeId: string): number {
    let sum = 0;
    for (const idx of this.byEmployee.get(employeeId) ?? []) {
      const s = this.shifts[idx];
      if (s.status === "WORKED" && this.weekDateSet.has(s.date)) {
        sum += this.durations[idx];
      }
    }
    return sum;
  }

  /** Total WORKED hours of the employee on a given day. */
  dailyHours(employeeId: string, date: string): number {
    let sum = 0;
    for (const idx of this.byEmployee.get(employeeId) ?? []) {
      const s = this.shifts[idx];
      if (s.status === "WORKED" && s.date === date) sum += this.durations[idx];
    }
    return sum;
  }

  /** True if the employee already has any shift (any status) on the slot. */
  isBooked(employeeId: string, date: string, service: ServiceType): boolean {
    return (
      (this.bySlot.get(employeeSlotKey(employeeId, date, service))?.length ??
        0) > 0
    );
  }

  /** First WORKED shift of the employee on the slot, if any. */
  findWorked(
    employeeId: string,
    date: string,
    service: ServiceType,
  ): Shift | undefined {
    for (const idx of this.bySlot.get(
      employeeSlotKey(employeeId, date, service),
    ) ?? []) {
      if (this.shifts[idx].status === "WORKED") return this.shifts[idx];
    }
    return undefined;
  }

  /** Number of WORKED shifts already assigned to a role on a slot. */
  assignedCount(date: string, service: ServiceType, roleId: string): number {
    return this.assigned.get(roleSlotKey(date, service, roleId)) ?? 0;
  }
}
