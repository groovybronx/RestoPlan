# Scheduling, Rules & Analytics

Pure business logic lives inside `src/domain/` with zero React or IndexedDB imports.

## Operation Modes

- `COUPURE`: two services per day (`MIDI` and `SOIR`).
- `CONTINU`: single continuous service (`MIDI` slot key).
- `MIXTE`: supports both `MIDI` and `SOIR` configurations per day.

## Configurable HCR Labour Rules (`Settings`)

Rules are stored in `Settings` (editable live in `SettingsView` and during `OnboardingWizard`) rather than hardcoded:

- **Daily rest** (`enableDailyRestRule`, `minDailyRestHours`): minimum rest duration between a `SOIR` shift and the following day's `MIDI` shift (default `11h`).
- **Daily amplitude** (`enableDailyAmplitudeRule`, `maxDailyAmplitudeHours`): maximum total span between first shift start and last shift end on a given day, breaks/splits included (`calculateDailyAmplitudeHours()`).
- **Meal break deduction** (`enableMealBreak`, `defaultBreakMinutes`): automatically deducts break minutes from effective shift duration (`calculateEffectiveDurationHours()`), with optional per-shift override via `Shift.breakMinutes` (`resolveShiftBreakMinutes()`).
- **Weekly rest** (`minWeeklyRestDays`, `requireConsecutiveRestDays`): minimum rest days per week for `CONTRACT` staff, with optional consecutive-days enforcement.

## Auto-Scheduling (`src/domain/scheduler.ts` & `src/domain/scheduler/`)

Orchestrated by `src/domain/scheduler.ts` with focused helpers under `src/domain/scheduler/` (`rules.ts`, `restBlocks.ts`, `operations.ts`).

- `autoPlanWeekWithSummary()` (and the backwards-compatible `autoPlanWeek()` wrapper): generates weekly shifts prioritizing `CONTRACT` employees over `EXTRA`, respecting skills, daily/weekly caps, absences, fixed rest days, meal breaks, and configured rest/amplitude rules. Uses `ShiftBook` (`src/domain/shiftBook.ts`) as an indexed in-memory shift ledger (`add`, `reassign`, `weeklyHours`, `dailyHours`, `isBooked`, `findWorked`, `assignedCount`).
  - Preserves all shifts marked `isLocked: true` on the active week (counts them toward headcount, hours, and HCR rest rules, and excludes them from Phase 3 rebalancing).
  - Auto-injects recurring `Employee.fixedSchedule` entries for active employees with `autoApplyOnAutoSchedule: true` (marking injected shifts `isLocked: true`, skipping conflicts such as absences/closed slots/missing roles, and reporting `injectedFixedCount` / `skippedFixedConflicts`).
- `fillGapsWithExtras()`: fills remaining `understaffedSlots` using available `EXTRA` staff without replacing existing worked or locked shifts.
- `copyPreviousWeekShifts()`: duplicates shifts from the previous Monday week into the active week while preserving target-week `isLocked` shifts (and stripping `isLocked` from copied shifts).
- `applyWeekTemplateToWeek()` (`src/domain/weekTemplates.ts`): preserves target-week `isLocked` shifts and skips colliding template slots.

## Per-Employee Fixed Schedules (`src/domain/fixedSchedule.ts`)

- `captureEmployeeFixedSchedule()`: extracts an employee's `WORKED` and `REST` shifts from a target week into a reusable `EmployeeFixedSchedule` (`CP` and `AM` are ignored).
- `previewFixedScheduleApplication()`: computes shifts to insert, replaceable `WORKED`/`REST` shift IDs, and conflicts (`ABSENCE`, `CLOSED_SLOT`, `MISSING_ROLE`, `FIXED_REST_DAY`, `EXISTING_NON_WORKED`). Never overwrites existing `CP` or `AM` shifts.
- `applyFixedScheduleToShifts()`: applies a preview cleanly without modifying other weeks or `CP`/`AM` entries.
- `getFixedScheduleContradictions()`: flags `WORKED` fixed entries that reference a deleted role.
- `getFixedRestDaysFromSchedule()`: derives full-day rest indices (`0..6`) for compact roster badges (`TeamTable` / `TeamCardsGrid`).

## Absences & Fixed Rest Slots (`src/domain/absences.ts`)

- **Date-range absences**: inclusive range (`startDate <= dateIso && dateIso <= endDate`) for `CONGE_PAYE` (`CP`), `MALADIE` (`AM`), and `REPOS_EXC` (`RE`).
- **Fixed rest slots**: recurring weekly rest entries stored in `Employee.fixedSchedule.shifts` (`status: "REST"`), checked per `(dayOfWeek, service)` via `isFixedRestOnSlot()` (single source of truth; legacy `fixedRestDays` was removed and auto-migrated on load/import).
- `getEmployeeSlotBlockReason()` returns a `SlotBlockReason` (`kind: "ABSENCE" | "FIXED_REST"`) with display labels (`short`, `label`, `detail` — e.g. `RF` / `Repos fixe` for fixed rest days).
- `validateShiftDrop()` strictly validates drag-and-drop moves and copies across:
  1. Open service check (`isSlotOpen`)
  2. Source-equals-target guard (in move mode)
  3. Absence / fixed rest day check (for `WORKED` shifts)
  4. Required skill check (for `WORKED` shifts)
  5. Duplicate shift check on target `(employeeId, dateIso, service)`

## Smart Candidate Ranking (`src/domain/assignment.ts`)

- `rankCandidatesForSlot()` ranks employees for an unassigned slot (powering `QuickAssignModal`) while reading all legal thresholds directly from `settings`:
  1. Available candidates before blocked ones (blocked reasons include absences, fixed rest days, daily/weekly hour caps, daily rest, and daily amplitude).
  2. Employees with the matching role skill before fallback employees.
  3. `CONTRACT` employees with a positive weekly contract deficit first (largest deficit first).
  4. Higher skill priority (`#1` before `#2`).
  5. `CONTRACT` before `EXTRA`.
  6. Fewer weekly hours first (equity), then alphabetical by first name.

## Analytics & Alerts (`src/domain/analytics.ts`)

- `computeAnalytics()` computes:
  - `employeeHours`, `employeeDailyHours` (net of resolved meal breaks), and `employeeRestDays`
  - `roleStats` (needed vs planned hours/slots, extra hours)
  - `understaffedSlots` (feeds both `PlanningByRoleView` and the `Non assignés` row in `PlanningByEmployeeView`)
  - `alerts` (`WARNING` / `ERROR`): understaffed slots, weekly/daily hour caps, contract overtime, weekly/consecutive rest rules, daily rest (`ERROR`), daily amplitude (`ERROR`), and absence or fixed-rest-day conflicts (`ERROR`)
  - `weekFactor` scales contract/needed targets for `DAY` (`1/7`), `WEEK` (`1`), and `MONTH` (`daysInMonth / 7`).

## Lock & Publish Enforcement (`src/hooks/planning/`)

- **Strict day/week locks (`Lock`)**: `isWeekPublishedInDb(db, weekKey)` and `isDateLockedInDb(db, dateIso)` (in `src/hooks/planning/useWeekLockAndPublish.ts`) block all edits (save, delete, drag-and-drop, bulk actions, and pin toggles) on locked dates or published weeks.
- **Shift-level pin (`Shift.isLocked` / `Pin`)**: `handleToggleShiftLock()` and `handleToggleEmployeeWeekLock()` (in `src/hooks/planning/useShiftMutations.ts`) protect individual shifts or an employee's active week against auto-scheduling, Phase 3 rebalancing, `copyPreviousWeekShifts`, and `applyWeekTemplateToWeek`, while still allowing manual edits.

## Automated Tests

Run `npm test` (Vitest) to execute `220` tests across `19` test files:

- `src/utils/__tests__/time.test.ts`
- `src/utils/__tests__/keys.test.ts`
- `src/utils/__tests__/labels.test.ts`
- `src/data/__tests__/defaults.test.ts`
- `src/storage/__tests__/database.test.ts`
- `src/domain/__tests__/absences.test.ts`
- `src/domain/__tests__/analytics.test.ts`
- `src/domain/__tests__/assignment.test.ts`
- `src/domain/__tests__/fixedSchedule.test.ts`
- `src/domain/__tests__/scheduler.test.ts`
- `src/domain/__tests__/schedulerInvariants.test.ts` (property-based invariants)
- `src/domain/__tests__/shiftBook.test.ts`
- `src/domain/__tests__/weekTemplates.test.ts`
- `src/storage/__tests__/importExport.test.ts`
- `src/hooks/__tests__/usePlanningDerivedState.test.ts`
- `src/components/__tests__/employeeGridHelpers.test.ts`
- `src/components/__tests__/employeeDrawerHelpers.test.ts`
- `src/components/__tests__/onboardingHelpers.test.ts`
- `src/components/__tests__/teamHelpers.test.ts`

Run `npm run test:e2e` (Playwright) to execute `5` end-to-end tests in Chromium covering critical UI flows:

- `e2e/critical-flows.spec.ts`
