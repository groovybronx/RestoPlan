import type { CalendarWeek, DateInfo, DayInfo } from "../types";

export const DAYS: DayInfo[] = [
  { index: 0, label: "Lundi", short: "Lun" },
  { index: 1, label: "Mardi", short: "Mar" },
  { index: 2, label: "Mercredi", short: "Mer" },
  { index: 3, label: "Jeudi", short: "Jeu" },
  { index: 4, label: "Vendredi", short: "Ven" },
  { index: 5, label: "Samedi", short: "Sam" },
  { index: 6, label: "Dimanche", short: "Dim" },
];

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseISODate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function getMondayOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = Sun, 1 = Mon
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

/** Moves a date by whole months, anchored on day 1 to avoid overflow (Jan 31 + 1 month). */
export function shiftMonth(date: Date, deltaMonths: number): Date {
  const next = new Date(date);
  next.setDate(1);
  next.setMonth(next.getMonth() + deltaMonths);
  return next;
}

export function getDayOfWeekIndex(date: Date): number {
  const day = date.getDay();
  return day === 0 ? 6 : day - 1; // 0 = Monday .. 6 = Sunday
}

export function getISOWeekKey(date: Date): string {
  return formatDateISO(getMondayOfWeek(date));
}

export function getWeekDates(mondayDate: Date): DateInfo[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(mondayDate, i);
    return {
      date: d,
      iso: formatDateISO(d),
      dayOfWeek: i,
      label: DAYS[i].label,
      short: DAYS[i].short,
      dayNum: d.getDate(),
      monthShort: d.toLocaleDateString("fr-FR", { month: "short" }),
    };
  });
}

export function getMonthDates(year: number, month: number): DateInfo[] {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: lastDay }, (_, i) => {
    const d = new Date(year, month, i + 1);
    const dayOfWeek = getDayOfWeekIndex(d);
    return {
      date: d,
      iso: formatDateISO(d),
      dayOfWeek,
      label: DAYS[dayOfWeek].label,
      short: DAYS[dayOfWeek].short,
      dayNum: i + 1,
      monthShort: d.toLocaleDateString("fr-FR", { month: "short" }),
    };
  });
}

export function getMonthCalendarWeeks(
  year: number,
  month: number,
): CalendarWeek[] {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startMonday = getMondayOfWeek(firstDay);
  const weeks: CalendarWeek[] = [];
  let cursor = new Date(startMonday);

  while (cursor <= lastDay || weeks.length < 5) {
    const week = getWeekDates(cursor).map((d) => ({
      ...d,
      inCurrentMonth: d.date.getMonth() === month,
    }));
    weeks.push({ mondayIso: formatDateISO(cursor), days: week });
    cursor = addDays(cursor, 7);
    if (cursor > lastDay && weeks.length >= 4) break;
  }

  return weeks;
}

export function parseTimeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.split(":").map(Number);
  const hours = Number.isFinite(parts[0]) ? parts[0] : 0;
  const minutes = Number.isFinite(parts[1]) ? parts[1] : 0;
  return hours * 60 + minutes;
}

export function calculateDurationHours(
  startTime: string,
  endTime: string,
): number {
  const start = parseTimeToMinutes(startTime);
  let end = parseTimeToMinutes(endTime);
  if (end <= start) {
    end += 24 * 60; // Crosses midnight (e.g., 18:00 -> 00:00 = 6h)
  }
  return Math.round(((end - start) / 60) * 100) / 100;
}

/** Resolves effective break minutes for a worked shift (per-shift override wins). */
export function resolveShiftBreakMinutes(
  shiftBreakMinutes: number | undefined,
  enableMealBreak: boolean,
  defaultBreakMinutes: number,
): number {
  if (shiftBreakMinutes !== undefined && Number.isFinite(shiftBreakMinutes)) {
    return Math.max(0, Math.round(shiftBreakMinutes));
  }
  if (!enableMealBreak || !Number.isFinite(defaultBreakMinutes)) {
    return 0;
  }
  return Math.max(0, Math.round(defaultBreakMinutes));
}

/** Calculates net worked hours after subtracting meal break minutes (clamped to >= 0). */
export function calculateEffectiveDurationHours(
  startTime: string,
  endTime: string,
  breakMinutes: number,
): number {
  const start = parseTimeToMinutes(startTime);
  let end = parseTimeToMinutes(endTime);
  if (end <= start) {
    end += 24 * 60;
  }
  const safeBreak = Number.isFinite(breakMinutes)
    ? Math.max(0, breakMinutes)
    : 0;
  const netMinutes = Math.max(0, end - start - safeBreak);
  return Math.round((netMinutes / 60) * 100) / 100;
}

/** Calculates total daily amplitude in hours (first start to last end, breaks/splits included). */
export function calculateDailyAmplitudeHours(
  shifts: Array<{ startTime: string; endTime: string }>,
): number {
  if (shifts.length === 0) return 0;
  let earliestStart = Infinity;
  let latestEnd = -Infinity;
  for (const s of shifts) {
    const start = parseTimeToMinutes(s.startTime);
    let end = parseTimeToMinutes(s.endTime);
    if (end <= start) {
      end += 24 * 60;
    }
    if (start < earliestStart) earliestStart = start;
    if (end > latestEnd) latestEnd = end;
  }
  if (!Number.isFinite(earliestStart) || !Number.isFinite(latestEnd)) {
    return 0;
  }
  return Math.round(((latestEnd - earliestStart) / 60) * 100) / 100;
}

export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded)
    ? `${rounded}h`
    : `${rounded.toString().replace(".", ",")}h`;
}

export function formatHoursHHMM(hours: number): string {
  const absMinutes = Math.round(Math.abs(hours) * 60);
  const h = Math.floor(absMinutes / 60);
  const m = absMinutes % 60;
  return `${String(h).padStart(2, "0")}h${String(m).padStart(2, "0")}`;
}

export function getISOWeekNumber(date: Date): number {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNr = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const firstDayNr = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNr + 3);
  const diff = target.getTime() - firstThursday.getTime();
  return 1 + Math.round(diff / (7 * 24 * 60 * 60 * 1000));
}

export function generateId(prefix = "id"): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
