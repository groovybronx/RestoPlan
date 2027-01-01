# Data Model & Persistence

All user data stays locally in the browser using **Dexie.js (IndexedDB)** with no backend server.

## Core Collections (`src/types.ts`)

| Collection       | Type                                       | Key Fields                                                                                                                                                                                                                                                                                                      |
| ---------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `settings`       | `Settings`                                 | `id`, `restaurantName`, `operationMode` (`COUPURE`, `CONTINU`, `MIXTE`), `enableDailyRestRule`, `minDailyRestHours`, `enableDailyAmplitudeRule`, `maxDailyAmplitudeHours`, `enableMealBreak`, `defaultBreakMinutes`, `minWeeklyRestDays`, `requireConsecutiveRestDays`, default service hours, `scheduleConfig` |
| `roles`          | `Role[]`                                   | `id`, `name`, `department` (`SALLE`, `CUISINE`), `color`, `sortOrder`, `isManager?`                                                                                                                                                                                                                             |
| `employees`      | `Employee[]`                               | `id`, `firstName`, `lastName`, `status` (`CONTRACT`, `EXTRA`), `weeklyContractHours`, `maxHoursPerDay`, `maxHoursPerWeek`, ranked `skills`, `fixedSchedule?` (`autoApplyOnAutoSchedule`, `shifts[]` of `WORKED`/`REST`), `active`                                                                               |
| `shifts`         | `Shift[]`                                  | `id`, `weekKey`, `date`, `service` (`MIDI`, `SOIR`), `employeeId`, `roleId`, `department`, `startTime`, `endTime`, `breakMinutes?`, `status` (`WORKED`, `REST`, `CP`, `AM`), `isAutoFilledExtra?`, `isLocked?` (Pin: protected from auto-planning & bulk overwrites, still manually editable)                   |
| `absences`       | `Absence[]`                                | `id`, `employeeId`, `type` (`CONGE_PAYE`, `MALADIE`, `REPOS_EXC`), `startDate`, `endDate`, `note?`                                                                                                                                                                                                              |
| `shiftTemplates` | `ShiftTemplate[]` (optional on `Database`) | `id`, `name`, `service` (`MIDI`, `SOIR`), `roleId?`, `startTime`, `endTime`, `breakMinutes?`                                                                                                                                                                                                                    |
| `lockedDates`    | `string[]` (optional on `Database`)        | ISO date strings (`YYYY-MM-DD`) locked against edits and drops                                                                                                                                                                                                                                                  |
| `publishedWeeks` | `string[]` (optional on `Database`)        | ISO Monday week keys (`YYYY-MM-DD`) published and strictly locked                                                                                                                                                                                                                                               |

## IndexedDB Schema (`src/storage/database.ts`)

- Database name: `restoplan_indexeddb` (Dexie `version(4)`).
- Schema evolution:
  - `version(1)`: initial tables (`settings`, `roles`, `employees`, `shifts`, `absences`, `unavailabilities`, `snapshots`, `meta`).
  - `version(2)`: added `shiftTemplates`.
  - `version(3)`: removed `unavailabilities` (`unavailabilities: null`), replaced by per-employee `fixedRestDays` (later migrated to `fixedSchedule`).
  - `version(4)`: added `weekTemplates` for reusable week templates and annual season assignments.
- Active tables in `version(4)`:
  - `settings` (`id`)
  - `roles` (`id, department, sortOrder`)
  - `employees` (`id, status, active`)
  - `shifts` (`id, weekKey, date, employeeId, roleId, [employeeId+date]`)
  - `absences` (`id, employeeId, startDate, endDate, type`)
  - `shiftTemplates` (`id, name, service, roleId`)
  - `weekTemplates` (`id, name, isDefault, createdAt`)
  - `snapshots` (`id, createdAt`)
  - `meta` (`key`)
- Metadata keys stored in `meta`:
  - `onboarding_completed`: `"true"` when onboarding has been finished.
  - `locked_dates`: JSON-serialized `string[]` of locked ISO dates.
  - `published_weeks`: JSON-serialized `string[]` of published week keys.

Storing `locked_dates` and `published_weeks` inside `meta` preserves backwards compatibility without requiring an extra schema migration. If either metadata entry is corrupted, `loadDatabaseAsync()` resets it safely to `[]` and returns a non-fatal user-facing `warning` instead of failing silently.

## Legacy Migration & Onboarding

- On startup, `loadDatabaseAsync()` checks IndexedDB first.
- If empty, it attempts a validated migration from legacy `localStorage` (`STORAGE_KEY`). Invalid legacy payloads are never overwritten silently; a user-facing warning is returned.
- If no legacy data exists, `needsOnboarding: true` launches `OnboardingWizard` (3-step setup, JSON import, or optional demo dataset).

## Snapshots

- Up to `15` rotating `DatabaseSnapshot` records (`MAX_SNAPSHOTS = 15`).
- Created before JSON imports, onboarding resets, snapshot restores, and `autoPlanWeek`, or manually from `ImportExportModal`.

## JSON Import / Export (`src/storage/importExport.ts` & `src/storage/schemas.ts`)

- `EXPORT_SCHEMA_VERSION = 1`: `serializeDatabaseExport()` includes `schemaVersion` in every JSON export.
  - Older unversioned exports are accepted as schema version `0`.
  - Payloads with a higher `schemaVersion` than supported are rejected with an explicit upgrade message.
- `validateDatabasePayload()` validates payloads declaratively using **Zod** schemas (`src/storage/schemas.ts`: `databaseImportPayloadSchema`, `settingsPatchSchema`, `roleSchema`, `rawEmployeeSchema`, `shiftSchema`, `absenceSchema`, `shiftTemplateSchema`, `weekTemplateSchema`). Missing `Shift.weekKey` values are computed cleanly from `date`.
- Legacy `fixedRestDays` arrays found in older IndexedDB records or JSON exports are automatically migrated into explicit `REST` entries inside `Employee.fixedSchedule.shifts` (via `migrateLegacyEmployeeRecord()`).
- Older JSON backups without `shiftTemplates`, `fixedSchedule`, `isLocked`, `lockedDates`, or `publishedWeeks` remain importable and default safely.
- Supported import modes:
  - `merge`: merges collections by `id`, unions `lockedDates` / `publishedWeeks`, and uses `ImportMergeHints` (`settingsPatch`, `hasRoles`) so omitted optional sections do not overwrite customized local settings or roles with defaults.
  - `replace`: replaces the full database after taking a safety snapshot.

## Persistence Boundary & Future Sync Conventions

- **`StorageAdapter` (`src/storage/storageAdapter.ts`)**: `useRestoPlanDb` interacts with storage exclusively through `StorageAdapter` (defaulting to `dexieStorageAdapter` from `src/storage/database.ts`), so future cloud or hybrid sync adapters can be plugged in without modifying hooks or domain code.
- **Collision-free client IDs**: `generateId(prefix)` (`src/utils/time.ts`) uses `crypto.randomUUID()` (`${prefix}_${uuid}`) to avoid ID collisions across devices.
- **Sync timestamps**: core entities (`Role`, `Employee`, `Shift`, `ShiftTemplate`, `WeekTemplate`, `Absence`) carry an optional ISO `updatedAt?: string` field to prepare for conflict resolution.
- **Planned vs. Actual separation**: `Shift` strictly represents the **planned** schedule. Future time-clock / attendance tracking must be stored in a dedicated entity (e.g., `TimeEntry` / `ClockEvent`) instead of overloading `Shift`.
