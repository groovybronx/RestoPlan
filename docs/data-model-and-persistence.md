# Data Model & Persistence

All user data stays locally in the browser using **Dexie.js (IndexedDB)** with no backend server.

## Core Collections (`src/types.ts`)

| Collection         | Type                                | Key Fields                                                                                                                                        |
| ------------------ | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `settings`         | `Settings`                          | `id`, `restaurantName`, `operationMode` (`COUPURE`, `CONTINU`, `MIXTE`), rest rules, `scheduleConfig`                                             |
| `roles`            | `Role[]`                            | `id`, `name`, `department` (`SALLE`, `CUISINE`), `color`, `sortOrder`                                                                             |
| `employees`        | `Employee[]`                        | `id`, `firstName`, `lastName`, `status` (`CONTRACT`, `EXTRA`), `weeklyContractHours`, hour caps, ranked `skills`, `active`                        |
| `shifts`           | `Shift[]`                           | `id`, `weekKey`, `date`, `service` (`MIDI`, `SOIR`), `employeeId`, `roleId`, `department`, `startTime`, `endTime`, `status`, `isAutoFilledExtra?` |
| `absences`         | `Absence[]`                         | `id`, `employeeId`, `type` (`CONGE_PAYE`, `MALADIE`, `REPOS_EXC`), `startDate`, `endDate`, `note?`                                                |
| `unavailabilities` | `RecurringUnavailability[]`         | `id`, `employeeId`, `dayOfWeek` (`0`..`6`), `service` (`MIDI`, `SOIR`), `note?`                                                                   |
| `lockedDates`      | `string[]` (optional on `Database`) | ISO date strings (`YYYY-MM-DD`) locked against edits and drops                                                                                    |
| `publishedWeeks`   | `string[]` (optional on `Database`) | ISO Monday week keys (`YYYY-MM-DD`) published and strictly locked                                                                                 |

## IndexedDB Schema (`src/storage/database.ts`)

- Database name: `restoplan_indexeddb` (Dexie `version(1)`).
- Tables:
  - `settings` (`id`)
  - `roles` (`id, department, sortOrder`)
  - `employees` (`id, status, active`)
  - `shifts` (`id, weekKey, date, employeeId, roleId, [employeeId+date]`)
  - `absences` (`id, employeeId, startDate, endDate, type`)
  - `unavailabilities` (`id, employeeId, dayOfWeek, service`)
  - `snapshots` (`id, createdAt`)
  - `meta` (`key`)
- Metadata keys stored in `meta`:
  - `onboarding_completed`: `"true"` when onboarding has been finished.
  - `locked_dates`: JSON-serialized `string[]` of locked ISO dates.
  - `published_weeks`: JSON-serialized `string[]` of published week keys.

Storing `locked_dates` and `published_weeks` inside `meta` preserves backwards compatibility without requiring a breaking IndexedDB schema migration.

## Legacy Migration & Onboarding

- On startup, `loadDatabaseAsync()` checks IndexedDB first.
- If empty, it attempts a validated migration from legacy `localStorage` (`STORAGE_KEY`). Invalid legacy payloads are never overwritten silently; a user-facing warning is returned.
- If no legacy data exists, `needsOnboarding: true` launches `OnboardingWizard` (3-step empty setup, JSON import, or optional demo dataset).

## Snapshots

- Up to `15` rotating `DatabaseSnapshot` records (`MAX_SNAPSHOTS = 15`).
- Created before JSON imports, onboarding resets, snapshot restores, and `autoPlanWeek`, or manually from `ImportExportModal`.

## JSON Import / Export (`src/storage/importExport.ts`)

- `validateDatabasePayload()` strictly validates object shapes, required IDs, `absence.type`, `settings` fields, and `lockedDates`/`publishedWeeks` string arrays.
- Older JSON backups without `lockedDates` or `publishedWeeks` remain importable and default safely to empty arrays.
- Supported import modes:
  - `merge`: merges collections by `id` and unions `lockedDates` / `publishedWeeks`.
  - `replace`: replaces the full database after taking a safety snapshot.
