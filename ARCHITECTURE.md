# RestoPlan — Architecture & Technical Reference

RestoPlan is a local-first restaurant staff scheduling SPA built with React 18, TypeScript (strict), Vite 6, Tailwind CSS 4, Dexie.js (IndexedDB), `@dnd-kit/core`, and Vitest. All data lives in the browser; there is no backend.

## 1. Layer Map

| Layer                 | Directory / Files                                                                                                                                                                                                 | Responsibility                                                                                                                                                                          |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry & Orchestration | `src/main.tsx`, `src/App.tsx`                                                                                                                                                                                     | Mounts React, coordinates active tab/period/planning mode, modal state, and action wiring                                                                                               |
| Hooks                 | `src/hooks/useRestoPlanDb.ts`, `usePlanningDerivedState.ts`, `usePlanningActions.ts` (`→ planning/`), `useTeamActions.ts`, `useSettingsActions.ts`, `useUndoableDb.ts`, `useTheme.ts`, `useToast.ts`              | State hydration (`StorageAdapter`), derived planning metrics, undo/redo history, lock/publish guards, theme preference, toast feedback                                                  |
| UI Components         | `src/components/` (`AppMainContent.tsx`, `AppOverlays.tsx`, views, modals/drawers, and feature sub-folders `planning/`, `templates/`, `week-templates/`, `employee-drawer/`, `onboarding/`, `settings/`, `team/`) | Pure/memoized views, navigation shell, feature sub-modules, and accessible `<dialog>` modals/drawers                                                                                    |
| Domain                | `src/domain/scheduler.ts` (`→ scheduler/`), `analytics.ts`, `absences.ts`, `assignment.ts`, `fixedSchedule.ts`, `shiftBook.ts`, `weekTemplates.ts`                                                                | Pure business logic for scheduling, indexed shift ledger (`ShiftBook`), configurable HCR rules, fixed schedules, conflict detection, smart candidate ranking, and hybrid week templates |
| Persistence           | `src/storage/database.ts`, `src/storage/storageAdapter.ts`, `src/storage/schemas.ts`, `src/storage/importExport.ts`, `src/data/defaults.ts`                                                                       | `StorageAdapter` boundary, Dexie IndexedDB (`v4`) adapter, legacy `localStorage` migration, rotating snapshots, Zod-validated versioned JSON import/export                              |
| Styling & Tokens      | `src/styles/tokens.css`, `src/styles/palette.ts`, `src/index.css`                                                                                                                                                 | Centralized light/dark/print CSS variables, Tailwind v4 `@theme inline` bridge, pure JS role palette, `.rp-*` recipes                                                                   |
| Pure Foundations      | `src/types.ts`, `src/utils/{time,keys,labels,colors}.ts`                                                                                                                                                          | Shared types, calendar/date/service helpers, composite slot keys, French domain labels & ID prefixes, unified hex palette                                                               |

## 2. Project Structure

```text
src/
├── main.tsx                        # React entry point (mounts App, imports index.css)
├── App.tsx                         # Top-level orchestrator (tabs, modals, handlers, views)
├── types.ts                        # Shared domain & UI TypeScript contracts (0 dependencies)
├── index.css                       # Tailwind CSS v4 styles, component recipes, print utilities
├── styles/
│   ├── tokens.css                  # Semantic light/dark/print CSS variables & @theme bridge
│   └── palette.ts                  # Pure JS role color tokens and fallbacks
├── data/
│   └── defaults.ts                 # Seed data: roles, employees, default settings & shifts
├── utils/
│   ├── time.ts                     # Pure calendar/date/duration/amplitude utilities, DAYS, MONTH_LABELS_FR, DEFAULT_LOCALE, getActiveServicesForMode
│   ├── keys.ts                     # Composite slot key builders (dayServiceKey, employeeSlotKey, roleSlotKey, employeeDateKey, dateServiceKey)
│   ├── labels.ts                   # Domain labels and ID prefixes (formatDepartmentLabel, formatEmployeeStatusLabel, getEmployeeIdPrefix)
│   ├── colors.ts                   # Unified pure hex palette for roles and templates
│   └── __tests__/
│       ├── time.test.ts            # Unit tests for date, duration, and service helpers
│       ├── keys.test.ts            # Unit tests for composite slot keys
│       └── labels.test.ts          # Unit tests for domain labels and ID prefixes
├── domain/
│   ├── absences.ts                 # Absence & fixed-rest-day rules + DnD drop validator
│   ├── analytics.ts                # Period hours, rest days, HCR alerts, conflicts, coverage
│   ├── assignment.ts               # Smart candidate ranking for unassigned slots
│   ├── fixedSchedule.ts            # Recurring weekly shift & rest-slot rules
│   ├── scheduler.ts                # autoPlanWeek / autoPlanWeekWithSummary orchestrator & re-exports
│   ├── scheduler/
│   │   ├── rules.ts                # Slot timing & HCR daily rest/amplitude guards
│   │   ├── restBlocks.ts           # Consecutive weekly rest block planner
│   │   └── operations.ts           # copyPreviousWeekShifts, fillGapsWithExtras
│   ├── shiftBook.ts                # Indexed in-memory shift ledger used by the scheduler
│   ├── weekTemplates.ts            # Hybrid week templates, week resolution, preview & annual forecast
│   └── __tests__/                  # Unit & property-based invariant tests
├── storage/
│   ├── storageAdapter.ts           # StorageAdapter persistence boundary interface
│   ├── database.ts                 # Dexie.js IndexedDB schema (v4), dexieStorageAdapter, snapshots
│   ├── schemas.ts                  # Declarative Zod v4 schemas for JSON import/export
│   ├── importExport.ts             # Versioned JSON validation (Zod) + replace / merge-by-ID
│   └── __tests__/
│       └── importExport.test.ts    # Unit tests for JSON validation and import modes
├── hooks/
│   ├── useRestoPlanDb.ts           # Async hydration via StorageAdapter, persistence, snapshot & import
│   ├── usePlanningDerivedState.ts  # Derived week/day/month slices, analytics, lock/publish flags
│   ├── usePlanningActions.ts       # Thin composer wiring planning/ sub-hooks
│   ├── planning/
│   │   ├── useWeekLockAndPublish.ts # Day locks, week publish snapshots, safety snapshots
│   │   ├── useShiftMutations.ts     # Shift CRUD, DnD validation, individual/week pins
│   │   └── useAutoPlanAndTemplatesActions.ts # Auto-plan, copy week, extras, templates & fixed schedules
│   ├── useTeamActions.ts           # Employee & absence CRUD
│   ├── useSettingsActions.ts       # Live restaurant, role & schedule settings mutations
│   ├── useUndoableDb.ts            # In-memory undo/redo stack (MAX_UNDO_LEVELS = 20)
│   ├── useTheme.ts                 # Light/dark theme persistence
│   ├── useToast.ts                 # Toast notification state
│   └── __tests__/
│       └── usePlanningDerivedState.test.ts
└── components/
    ├── AppSidebar.tsx              # Navigation rail & theme toggle
    ├── PeriodToolbar.tsx           # Sticky period navigation, undo/redo, auto-plan, publish
    ├── AppMainContent.tsx          # Active tab & planning mode router
    ├── AppOverlays.tsx             # Modal, drawer, confirmation & toast host
    ├── PlanningByEmployeeView.tsx  # Weekly employee grid with DnD & visibility toggles (→ planning/)
    ├── PlanningByRoleView.tsx      # Weekly role-centric grid with quick assign
    ├── DayTimelineView.tsx         # Daily hourly timeline (08h → 04h)
    ├── MonthOverviewView.tsx       # Monthly calendar coverage overview
    ├── TeamView.tsx                # Staff roster workspace: table & cards, period-scaled deltas (→ team/)
    ├── StatsView.tsx               # Hours, contract vs extra, and role coverage statistics
    ├── SettingsView.tsx            # Establishment, HCR rules, hours & link to Templates (→ settings/)
    ├── WeekTemplatesModal.tsx      # Preview & apply week templates onto the active week (→ week-templates/)
    ├── EmployeeDetailDrawer.tsx    # 3-tab employee hub: overview, profile, absences (→ employee-drawer/)
    ├── OnboardingWizard.tsx        # First-run setup, JSON import & demo opt-in (→ onboarding/)
    ├── ShiftModal.tsx              # Create/edit/delete shift & reusable shift templates
    ├── QuickAssignModal.tsx        # Smart candidate picker for understaffed slots
    ├── AlertsDrawer.tsx            # Active WARNING / ERROR schedule alerts
    ├── ImportExportModal.tsx       # JSON import/export (merge vs replace) & snapshot manager
    ├── Modal.tsx / ConfirmDialog.tsx / StorageErrorBanner.tsx / ToastView.tsx
    ├── ServiceIcon.tsx             # Shared MIDI/SOIR Sun/Moon icon using semantic tokens
    ├── EmployeeStatusBadge.tsx     # Reusable CONTRACT / EXTRA status badge
    ├── planning/                   # PlanningByEmployeeView sub-components & pure grid helpers
    ├── templates/                  # TemplateStudioView (→ StudioPalette, StudioGrid, StudioToolbar), TemplateShiftEditorModal & AnnualSeasonsCalendar
    ├── week-templates/             # WeekTemplatesSidebar & WeekTemplatePreviewPanel
    ├── employee-drawer/            # EmployeeDetailDrawer tabs & pure formatting/skill helpers
    ├── onboarding/                 # OnboardingWizard steps & pure setup helpers
    ├── settings/                   # SettingsView cards & sections
    ├── team/                       # TeamView toolbar, cards, table & pure filter/sort helpers
    └── __tests__/                  # Unit tests for extracted pure UI helper modules
e2e/
└── critical-flows.spec.ts          # 5 Playwright E2E tests (onboarding, undo, lock, nav, export)
.github/
└── workflows/
    └── ci.yml                      # CI pipeline (typecheck, lint, test, build, Playwright E2E)
```

## 3. Dependency Flow

The dependency graph is strictly acyclic. `src/types.ts`, `src/utils/{time,keys,labels,colors}.ts`, and `src/styles/palette.ts` act as pure leaf foundations with no upward dependencies.

```mermaid
flowchart TD
    subgraph ENTRY["Entry & Hooks"]
        direction TB
        APP["src/App.tsx"]
        HOOKS["src/hooks/*"]
    end

    subgraph UI["UI Components"]
        direction TB
        SHELL["AppSidebar + PeriodToolbar"]
        VIEWS["Planning / DayTimeline / MonthOverview / Team / Stats / Settings / Templates"]
        MODALS["ShiftModal / QuickAssignModal / EmployeeDetailDrawer / AlertsDrawer / ImportExportModal / OnboardingWizard"]
    end

    subgraph DOMAIN["Pure Domain"]
        direction TB
        SCHED["scheduler.ts (+ scheduler/)"]
        ANA["analytics.ts"]
        ASSIGN["assignment.ts"]
        ABS["absences.ts"]
        FIXED["fixedSchedule.ts"]
        BOOK["shiftBook.ts"]
        TMPL["weekTemplates.ts"]
    end

    subgraph STORAGE["Persistence"]
        direction TB
        ADAPTER["storageAdapter.ts"]
        DB["database.ts (Dexie v4)"]
        SCHEMAS["schemas.ts (Zod v4)"]
        IMP["importExport.ts"]
        DEF["data/defaults.ts"]
    end

    subgraph CORE["Leaf Foundations & Tokens"]
        direction TB
        TIME["utils/time.ts"]
        UTILS["utils/{keys,labels,colors}.ts"]
        PALETTE["styles/palette.ts"]
        TYPES["types.ts"]
    end

    APP --> HOOKS
    APP --> SHELL
    APP --> VIEWS
    APP --> MODALS
    HOOKS --> ADAPTER
    HOOKS --> DB
    HOOKS --> IMP
    HOOKS --> SCHED
    HOOKS --> ANA
    VIEWS --> ABS
    VIEWS --> ANA
    VIEWS --> TMPL
    VIEWS --> PALETTE
    MODALS --> ASSIGN
    MODALS --> ABS
    MODALS --> PALETTE
    SCHED --> ANA
    SCHED --> ABS
    SCHED --> BOOK
    SCHED --> FIXED
    ASSIGN --> ABS
    ASSIGN --> TIME
    ANA --> ABS
    BOOK --> TIME
    TMPL --> TIME
    DB --> ADAPTER
    DB --> IMP
    DB --> DEF
    IMP --> SCHEMAS
    IMP --> DEF
    ABS --> TYPES
    ANA --> TIME
    SCHED --> TIME
    DB --> TIME
    DEF --> TIME
    TIME --> TYPES
    UTILS --> TYPES
    PALETTE --> UTILS
```

## 4. Enforced Architecture Rules (`graphit.architecture.json`)

Layer boundaries are codified in [`graphit.architecture.json`](./graphit.architecture.json):

- `types-are-leaf`: `src/types.ts` cannot import any higher layer (`utils`, `styles`, `data`, `domain`, `storage`, `hooks`, `components`, `entry`, `tests`).
- `utils-only-types`: `src/utils/**` (excluding `__tests__`) may only depend on `src/types.ts`.
- `styles-pure`: `src/styles/**` cannot import `data`, `domain`, `storage`, `hooks`, `components`, `entry`, or `tests`.
- `data-no-upward-imports`: `src/data/**` cannot import `styles`, `domain`, `storage`, `hooks`, `components`, `entry`, or `tests`.
- `domain-pure`: `src/domain/**` (excluding `__tests__`) cannot import `styles`, `storage`, `hooks`, `components`, `entry`, or `tests`.
- `storage-no-ui-or-domain`: `src/storage/**` (excluding `__tests__`) cannot import `styles`, `domain`, `hooks`, `components`, `entry`, or `tests`.
- `hooks-no-ui`: `src/hooks/**` (excluding `__tests__`) cannot import `components`, `entry`, or `tests`.
- `components-no-storage-or-entry`: UI components (`src/components/**`, excluding `__tests__`) must access persistence through hooks/`App.tsx` rather than importing `src/storage/**` directly.

## 5. Undo / Redo & Safety Guards

- `src/hooks/useUndoableDb.ts` keeps an in-memory stack (`MAX_UNDO_LEVELS = 20`) supporting both `undo()` and `redo()` with reactive `canUndo` / `canRedo` flags.
- Destructive actions (`autoPlanWeek`, employee deletion, template/week replacements) require confirmation via `src/components/ConfirmDialog.tsx`.
- `autoPlanWeek`, JSON imports, onboarding resets, and snapshot restores create an IndexedDB snapshot before mutating schedules and cancel cleanly if the snapshot fails.
- **Strict locks (`lockedDates`, `publishedWeeks`)** block all edits (save, delete, drag-and-drop, bulk actions, and pin toggles).
- **Shift-level pins (`Shift.isLocked`)** protect individual shifts (and auto-injected `fixedSchedule` entries) from `autoPlanWeek`, Phase 3 rebalancing, `copyPreviousWeekShifts`, and `applyWeekTemplateToWeek`, while still allowing manual edits.

## 6. Data Model (`src/types.ts`)

All persisted application state lives in a single `Database` structure:

| Collection       | Type                           | Key Fields                                                                                                                         |
| ---------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `settings`       | `Settings`                     | `id`, `operationMode` (`COUPURE` / `CONTINU` / `MIXTE`), rest rules, `scheduleConfig`                                              |
| `roles`          | `Role[]`                       | `id`, `name`, `department` (`SALLE` / `CUISINE`), `color`, `sortOrder`, `isManager?`, `updatedAt?`                                 |
| `employees`      | `Employee[]`                   | `id`, `status` (`CONTRACT` / `EXTRA`), hour caps, ranked `skills`, `fixedSchedule?`, `active`, `updatedAt?`                        |
| `shifts`         | `Shift[]`                      | `id`, `weekKey`, `date`, `service` (`MIDI` / `SOIR`), `employeeId`, `roleId`, `breakMinutes?`, `status`, `isLocked?`, `updatedAt?` |
| `absences`       | `Absence[]`                    | `id`, `employeeId`, `type` (`CONGE_PAYE` / `MALADIE` / `REPOS_EXC`), `startDate`, `endDate`, `note?`, `updatedAt?`                 |
| `shiftTemplates` | `ShiftTemplate[]` (optional)   | `id`, `name`, `service`, `roleId?`, `startTime`, `endTime`, `breakMinutes?`, `updatedAt?`                                          |
| `weekTemplates`  | `WeekTemplate[]` (optional)    | `id`, `name`, `isDefault`, `createdAt`, per-slot config & optional pre-assigned staff, `updatedAt?`                                |
| `lockedDates`    | `string[]` (optional, in meta) | ISO date strings (`YYYY-MM-DD`) locked against edits and drops                                                                     |
| `publishedWeeks` | `string[]` (optional, in meta) | ISO Monday week keys (`YYYY-MM-DD`) published and strictly locked                                                                  |

## 7. Persistence, Migration & Snapshots

Managed by [`src/storage/database.ts`](./src/storage/database.ts) and [`src/hooks/useRestoPlanDb.ts`](./src/hooks/useRestoPlanDb.ts):

- **IndexedDB database**: `restoplan_indexeddb` (Dexie `v4`) with indexed tables for `settings`, `roles`, `employees`, `shifts` (`[employeeId+date]` compound index), `absences`, `shiftTemplates`, `snapshots`, and `meta` (`onboarding_completed`, `locked_dates`, `published_weeks`).
- **Legacy migration**: On first load when IndexedDB is empty, `loadDatabaseAsync()` checks `localStorage["restoplan_db_v2"]`, validates the payload via `validateDatabasePayload()`, migrates it into Dexie, and saves an initial automatic snapshot.
- **First-run onboarding**: When IndexedDB is empty and no legacy `localStorage` data exists, `loadDatabaseAsync()` returns `{ database: createEmptyDatabase(), needsOnboarding: true }` without seeding demo records. `OnboardingWizard` lets users configure restaurant name/mode/hours, roles, and optional first employees, import an existing JSON backup, or explicitly opt into demo data. Completion is tracked via `meta["onboarding_completed"] = "true"`.
- **Snapshots**: Rotating `DatabaseSnapshot` entries (`MAX_SNAPSHOTS = 15`), created automatically before JSON imports, reset/reopen onboarding, snapshot restore, `autoPlanWeek`, and manual creation from `ImportExportModal`.
- **Hydration safety**: `useRestoPlanDb` guards persistence with `skipNextPersistRef` so the initial default state never overwrites persisted IndexedDB data before hydration completes.

## 8. JSON Import / Export

Implemented in [`src/storage/importExport.ts`](./src/storage/importExport.ts) and [`src/storage/schemas.ts`](./src/storage/schemas.ts), exposed via [`src/components/ImportExportModal.tsx`](./src/components/ImportExportModal.tsx):

- **Versioning**: `serializeDatabaseExport()` embeds `EXPORT_SCHEMA_VERSION = 1`. Legacy unversioned exports are read as schema version `0`; payloads with a higher `schemaVersion` than supported are rejected explicitly.
- **Validation**: `parseImportJsonText()` delegates to `validateDatabasePayload()`, which validates payloads declaratively using **Zod v4** schemas (`databaseImportPayloadSchema`, `settingsPatchSchema`, `roleSchema`, `rawEmployeeSchema`, `shiftSchema`, `absenceSchema`, `shiftTemplateSchema`, `weekTemplateSchema`). Legacy `fixedRestDays` arrays are auto-migrated into `Employee.fixedSchedule.shifts` (`REST` entries), and missing `Shift.weekKey` values are computed from `date`. Errors are surfaced explicitly to the user.
- **Modes**:
  - `merge`: merges each collection by `id` (updates matching IDs, appends new ones, unions `lockedDates` / `publishedWeeks`, and uses `ImportMergeHints` so omitted optional sections do not overwrite customized local settings or roles).
  - `replace`: replaces the full database after creating a backup snapshot.

## 9. Absences, Fixed Rest Days & Scheduling Rules

Centralized in [`src/domain/absences.ts`](./src/domain/absences.ts) and [`src/domain/fixedSchedule.ts`](./src/domain/fixedSchedule.ts):

- **Date-range absences**: Inclusive comparison (`startDate <= dateIso && dateIso <= endDate`). Supported types: `CONGE_PAYE` (`CP`), `MALADIE` (`AM`), `REPOS_EXC` (`RE`).
- **Fixed rest slots & schedules**: Recurring weekly shifts and rest slots stored on `Employee.fixedSchedule` (`WORKED` / `REST` per `dayOfWeek` and `service`). Full-day rest is represented by all active services marked `REST` (legacy `fixedRestDays` is auto-migrated on load/import by `migrateLegacyEmployeeRecord()`).
- **Scheduler integration** ([`src/domain/scheduler.ts`](./src/domain/scheduler.ts)): Both `autoPlanWeek` and `fillGapsWithExtras` skip candidates for which `isEmployeeBlockedOnSlot()` returns `true`.
- **Analytics integration** ([`src/domain/analytics.ts`](./src/domain/analytics.ts)): Any `WORKED` shift overlapping an absence or fixed rest day emits an `ERROR` alert (`id: absence_conflict_<shiftId>`) displayed in `AlertsDrawer`, `EmployeeDetailDrawer`, and visually flagged on the shift card.

## 10. Drag & Drop (`@dnd-kit/core`)

Implemented in [`src/components/PlanningByEmployeeView.tsx`](./src/components/PlanningByEmployeeView.tsx):

- **Sensors**: `PointerSensor` (6px activation distance so clicks continue to open `ShiftModal`) + `KeyboardSensor`.
- **Move vs Copy**: Moves by default; holding `Alt`, `Ctrl`, or `Meta` clones the shift to the target slot with a new generated ID. The `DragOverlay` displays `MOVE` or `COPIE`.
- **Strict drop validation**: `validateShiftDrop()` rejects dropping a shift when:
  1. Target service is closed
  2. Target cell is identical to source (in move mode)
  3. Target employee is absent or unavailable on the slot (for `WORKED` shifts)
  4. Target employee lacks the required `roleId` skill (for `WORKED` shifts)
  5. Target cell already contains another shift for that employee
- **User feedback**: Hovered cells highlight green (`valid`) or red (`invalid`); rejected drops show an error toast explaining the exact reason.

## 11. Testing Scope

Automated unit and property-based invariant tests live alongside each layer in `__tests__/` directories (`npm test` runs `220` Vitest tests across `19` files):

- `src/utils/__tests__/time.test.ts` — date, duration, meal break, and amplitude helpers.
- `src/utils/__tests__/keys.test.ts` — composite slot key builders.
- `src/utils/__tests__/labels.test.ts` — domain labels and ID prefixes.
- `src/data/__tests__/defaults.test.ts` — default seed integrity.
- `src/domain/__tests__/absences.test.ts` — inclusive absence ranges, fixed rest days, and strict `validateShiftDrop` rules.
- `src/domain/__tests__/analytics.test.ts` — hours, rest days, HCR alerts, and coverage metrics.
- `src/domain/__tests__/assignment.test.ts` — smart candidate ranking (`rankCandidatesForSlot`).
- `src/domain/__tests__/fixedSchedule.test.ts` — recurring weekly shift capture, preview, apply, and conflict rules.
- `src/domain/__tests__/scheduler.test.ts` — `autoPlanWeek` and `fillGapsWithExtras` respecting blocked slots and HCR rules.
- `src/domain/__tests__/schedulerInvariants.test.ts` — seeded property-based scheduling invariants.
- `src/domain/__tests__/shiftBook.test.ts` — indexed shift ledger operations.
- `src/domain/__tests__/weekTemplates.test.ts` — hybrid templates, default migration, week resolution, exact shift times, and annual capacity forecast.
- `src/storage/__tests__/database.test.ts` — storage type guards and database helpers.
- `src/storage/__tests__/importExport.test.ts` — Zod-validated versioned JSON validation, `merge`, and `replace` semantics.
- `src/hooks/__tests__/usePlanningDerivedState.test.ts` — derived period slices and slot shift input builder.
- `src/components/__tests__/` (`employeeDrawerHelpers`, `employeeGridHelpers`, `onboardingHelpers`, `teamHelpers`) — pure UI view helpers extracted from the modularized views.

End-to-end tests (`npm run test:e2e`, `5` Playwright Chromium tests):

- `e2e/critical-flows.spec.ts` — onboarding & IndexedDB persistence across reload, shift deletion & undo, week publish/lock guards, navigation across main views, and JSON backup export.
