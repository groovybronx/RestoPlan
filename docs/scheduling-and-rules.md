# Scheduling, Rules & Analytics

Pure business logic lives inside `src/domain/` with zero React or IndexedDB imports.

## Operation Modes

- `COUPURE`: two services per day (`MIDI` and `SOIR`).
- `CONTINU`: single continuous service (`MIDI` slot key).
- `MIXTE`: supports both `MIDI` and `SOIR` configurations per day.

## Auto-Scheduling (`src/domain/scheduler.ts`)

- `autoPlanWeek()`: generates weekly shifts prioritizing `CONTRACT` employees over `EXTRA`, respecting skills, daily/weekly caps, absences, recurring unavailabilities, and configured rest rules.
- `fillGapsWithExtras()`: fills remaining `understaffedSlots` using available `EXTRA` staff without replacing existing worked shifts.
- `copyPreviousWeekShifts()`: duplicates shifts from the previous Monday week into the active week.

## Absences & Unavailabilities (`src/domain/absences.ts`)

- **Date-range absences**: inclusive range (`startDate <= dateIso && dateIso <= endDate`) for `CONGE_PAYE` (`CP`), `MALADIE` (`AM`), and `REPOS_EXC` (`RE`).
- **Recurring unavailabilities**: matched by `(employeeId, dayOfWeek, service)`.
- `getEmployeeSlotBlockReason()` returns a `SlotBlockReason` (`ABSENCE` or `UNAVAILABLE`) with display labels (`short`, `label`, `detail`).
- `validateShiftDrop()` strictly validates drag-and-drop moves and copies across:
  1. Open service check (`isSlotOpen`)
  2. Source-equals-target guard (in move mode)
  3. Absence / unavailability check (for `WORKED` shifts)
  4. Required skill check (for `WORKED` shifts)
  5. Duplicate shift check on target `(employeeId, dateIso, service)`

## Analytics & Alerts (`src/domain/analytics.ts`)

- `computeAnalytics()` computes:
  - `employeeHours`, `employeeDailyHours`, `employeeRestDays`
  - `roleStats` (needed vs planned hours/slots, extra hours)
  - `understaffedSlots` (feeds both `PlanningByRoleView` and the `Non assignés` row in `PlanningByEmployeeView`)
  - `alerts` (`WARNING` / `ERROR`): understaffed slots, daily/weekly caps, rest rules, and absence conflicts
  - `weekFactor` scales contract/needed targets for `DAY` (`1/7`), `WEEK` (`1`), and `MONTH` (`daysInMonth / 7`).

## Lock & Publish Enforcement (`src/hooks/usePlanningActions.ts`)

- `isWeekPublishedInDb(db, weekKey)` checks whether a week key is published.
- `isDateLockedInDb(db, dateIso)` returns `true` if either the date itself is in `lockedDates` or its ISO week is published.
- Strictly blocks shift save, shift delete, drag-and-drop moves/copies, `copyPreviousWeek`, `fillGapsWithExtras`, and `autoPlanWeek` when locked or published.

## Automated Tests

Run `npm test` (Vitest) to execute `107` tests across `6` test files:

- `src/utils/__tests__/time.test.ts`
- `src/domain/__tests__/absences.test.ts`
- `src/domain/__tests__/analytics.test.ts`
- `src/domain/__tests__/scheduler.test.ts`
- `src/domain/__tests__/schedulerInvariants.test.ts` (property-based invariants)
- `src/storage/__tests__/importExport.test.ts`
