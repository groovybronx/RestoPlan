import { z } from "zod";

export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const nonEmptyIdSchema = z.string().refine((val) => val.trim().length > 0, {
  message: "Un identifiant non vide est requis.",
});

const isoDateSchema = z.string().regex(ISO_DATE_RE, {
  message: "Date ISO invalide (format attendu : AAAA-MM-JJ).",
});

const timeSchema = z.string().regex(HHMM_RE, {
  message: "Horaire invalide (format attendu : HH:MM).",
});

const optionalUpdatedAtSchema = z.string().optional();

const dayOfWeekSchema = z.number().int().min(0).max(6);

const departmentSchema = z.enum(["SALLE", "CUISINE"]);
const serviceTypeSchema = z.enum(["MIDI", "SOIR"]);
const operationModeSchema = z.enum(["COUPURE", "CONTINU", "MIXTE"]);
const shiftStatusSchema = z.enum(["WORKED", "REST", "CP", "AM"]);
const absenceTypeSchema = z.enum(["CONGE_PAYE", "MALADIE", "REPOS_EXC"], {
  message:
    "Chaque absence importée doit posséder un 'type' valide (CONGE_PAYE, MALADIE ou REPOS_EXC).",
});

export const halfDayConfigSchema = z.object({
  dayOfWeek: dayOfWeekSchema,
  service: serviceTypeSchema,
  isOpen: z.boolean(),
  startTime: z.string(),
  endTime: z.string(),
  requiredHeadcount: z.record(z.string(), z.number().finite().min(0)),
});

export const settingsPatchSchema = z.object({
  id: z.string().optional(),
  restaurantName: z.string().optional(),
  operationMode: operationModeSchema.optional(),
  enableDailyRestRule: z.boolean().optional(),
  minDailyRestHours: z.number().finite().min(0).optional(),
  enableDailyAmplitudeRule: z.boolean().optional(),
  maxDailyAmplitudeHours: z.number().finite().min(0).optional(),
  enableMealBreak: z.boolean().optional(),
  defaultBreakMinutes: z
    .number()
    .finite()
    .min(0)
    .transform((n) => Math.round(n))
    .optional(),
  minWeeklyRestDays: z.number().finite().min(0).optional(),
  requireConsecutiveRestDays: z.boolean().optional(),
  defaultMidiStart: z.string().optional(),
  defaultMidiEnd: z.string().optional(),
  defaultSoirStart: z.string().optional(),
  defaultSoirEnd: z.string().optional(),
  scheduleConfig: z.array(halfDayConfigSchema).optional(),
});

export const roleSchema = z.object({
  id: nonEmptyIdSchema,
  name: z.string(),
  department: z.string(),
  color: z.string().optional(),
  sortOrder: z.number().finite().optional(),
  isManager: z.boolean().optional(),
  updatedAt: optionalUpdatedAtSchema,
});

export const employeeSkillSchema = z.object({
  roleId: z.string(),
  priority: z.number().finite(),
});

export const employeeFixedShiftSchema = z.object({
  dayOfWeek: dayOfWeekSchema,
  service: serviceTypeSchema,
  roleId: z.string(),
  department: departmentSchema,
  startTime: timeSchema,
  endTime: timeSchema,
  breakMinutes: z.number().finite().min(0).optional(),
  status: z.enum(["WORKED", "REST"]),
});

export const employeeFixedScheduleSchema = z.object({
  autoApplyOnAutoSchedule: z.boolean(),
  shifts: z.array(employeeFixedShiftSchema),
});

export const rawEmployeeSchema = z
  .object({
    id: nonEmptyIdSchema,
    skills: z.array(employeeSkillSchema),
    fixedRestDays: z.array(dayOfWeekSchema).optional(),
    fixedSchedule: employeeFixedScheduleSchema.optional(),
    updatedAt: optionalUpdatedAtSchema,
  })
  .passthrough();

export const shiftSchema = z
  .object({
    id: nonEmptyIdSchema,
    weekKey: z.string().optional(),
    employeeId: z.string(),
    roleId: z.string(),
    department: departmentSchema,
    service: serviceTypeSchema,
    status: shiftStatusSchema,
    date: isoDateSchema,
    startTime: timeSchema.optional(),
    endTime: timeSchema.optional(),
    breakMinutes: z.number().finite().min(0).optional(),
    isLocked: z.boolean().optional(),
    updatedAt: optionalUpdatedAtSchema,
  })
  .passthrough();

export const absenceSchema = z
  .object({
    id: nonEmptyIdSchema,
    employeeId: z.string(),
    type: absenceTypeSchema,
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    note: z.string().optional(),
    updatedAt: optionalUpdatedAtSchema,
  })
  .passthrough();

export const shiftTemplateSchema = z
  .object({
    id: nonEmptyIdSchema,
    name: z.string().refine((val) => val.trim().length > 0),
    service: serviceTypeSchema,
    roleId: z.string().optional(),
    startTime: timeSchema,
    endTime: timeSchema,
    breakMinutes: z.number().finite().min(0).optional(),
    updatedAt: optionalUpdatedAtSchema,
  })
  .passthrough();

export const weekTemplateShiftSchema = z.object({
  id: z.string().optional(),
  dayOfWeek: dayOfWeekSchema,
  service: serviceTypeSchema,
  employeeId: z.string().optional(),
  roleId: z.string(),
  department: departmentSchema,
  startTime: timeSchema,
  endTime: timeSchema,
  breakMinutes: z.number().finite().min(0).optional(),
  status: shiftStatusSchema,
});

export const weekTemplateSchema = z.object({
  id: nonEmptyIdSchema,
  name: z.string().refine((val) => val.trim().length > 0),
  description: z.string().optional(),
  color: z.string().optional(),
  isDefault: z.boolean().optional(),
  openSlots: z.record(z.string(), z.boolean()).optional(),
  createdAt: z.string(),
  updatedAt: optionalUpdatedAtSchema,
  shifts: z.array(weekTemplateShiftSchema),
});

export const databaseImportPayloadSchema = z
  .object({
    schemaVersion: z.number().int().min(1).optional(),
    settings: settingsPatchSchema.optional(),
    roles: z.array(roleSchema).optional(),
    employees: z.array(rawEmployeeSchema).optional(),
    shifts: z.array(shiftSchema).optional(),
    absences: z.array(absenceSchema).optional(),
    shiftTemplates: z.array(shiftTemplateSchema).optional(),
    weekTemplates: z.array(weekTemplateSchema).optional(),
    weekTemplateAssignments: z.record(z.string(), z.string()).optional(),
    publishedWeekTemplates: z.record(z.string(), weekTemplateSchema).optional(),
    lockedDates: z.array(isoDateSchema).optional(),
    publishedWeeks: z.array(z.string()).optional(),
  })
  .passthrough();
