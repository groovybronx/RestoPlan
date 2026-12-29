# RestoPlan — Technical Documentation

RestoPlan is a local-first restaurant staff scheduling SPA built with React 18, TypeScript, Vite 6, Tailwind CSS 4, Dexie.js (IndexedDB), `@dnd-kit/core`, and Vitest.

## 1. Scripts & Tooling

| Command             | Purpose                                                                             |
| ------------------- | ----------------------------------------------------------------------------------- |
| `npm run dev`       | Start Vite dev server                                                               |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`)                                       |
| `npm test`          | Run Vitest unit tests (`vitest run`)                                                |
| `npm run build`     | Type-check project references (`tsc -b`) and build production bundle (`vite build`) |
| `npm run preview`   | Preview the production bundle locally                                               |

## 2. Project Structure

```text
src/
├── main.tsx                        # React entry point (mounts App, imports index.css)
├── App.tsx                         # Top-level orchestrator (tabs, modals, handlers, views)
├── types.ts                        # Shared domain & UI TypeScript contracts (0 dependencies)
├── index.css                       # Tailwind CSS v4 styles and print utilities
├── data/
│   └── defaults.ts                 # Seed data: roles, employees, default settings & shifts
├── utils/
│   └── time.ts                     # Pure calendar/date/duration utilities + DAYS constant
├── domain/
│   ├── absences.ts                 # Absence & recurring unavailability rules + DnD drop validator
│   ├── analytics.ts                # Period hours, rest days, HCR alerts, absence conflicts, coverage
│   ├── scheduler.ts                # autoPlanWeek, fillGapsWithExtras, copyPreviousWeekShifts
│   └── __tests__/
│       ├── absences.test.ts        # Unit tests for absence helpers and drop validation
│       └── scheduler.test.ts       # Unit tests for scheduler blocking and analytics conflict alerts
├── storage/
│   ├── database.ts                 # Dexie.js IndexedDB schema, localStorage migration, snapshots
│   ├── importExport.ts             # Strict JSON payload validation + replace / merge-by-ID
│   └── __tests__/
│       └── importExport.test.ts    # Unit tests for JSON validation and import modes
├── hooks/
│   └── useRestoPlanDb.ts           # Async IndexedDB hydration, persistence, snapshot & import hook
└── components/
    ├── PlanningByEmployeeView.tsx  # Weekly employee grid with @dnd-kit/core DnD & absence badges
    ├── PlanningByRoleView.tsx      # Weekly role-centric grid with quick assign
    ├── MonthOverviewView.tsx       # Monthly calendar coverage overview
    ├── TeamView.tsx                # Staff roster management
    ├── StatsView.tsx               # Hours, contract vs extra, and role coverage statistics
    ├── SettingsView.tsx            # Restaurant mode, hours, daily rest rules, required headcount
    ├── ShiftModal.tsx              # Create/edit/delete individual shift
    ├── QuickAssignModal.tsx        # Assign an employee to an understaffed slot
    ├── EmployeeModal.tsx           # Create/edit employee profile and ranked skills
    ├── EmployeeDetailDrawer.tsx    # Individual mini-schedule, text export, absences & unavailabilities
    ├── AlertsDrawer.tsx            # Active WARNING / ERROR schedule alerts
    ├── ImportExportModal.tsx       # JSON import/export (merge vs replace) + Dexie snapshot manager
    └── OnboardingWizard.tsx        # 3-step first-run setup without demo data (plus JSON import & optional demo)
```

## 3. Architecture & Dependency Flow

The dependency graph is acyclic (`28` analyzed files, `83` import edges, `0` cycles). `src/types.ts` and `src/utils/time.ts` act as pure foundations with no domain or data back-edges.

```mermaid
flowchart TD
    subgraph ENTRY["Entry & Orchestration"]
        direction TB
        MAIN["main.tsx"]
        APP["App.tsx"]
        HOOK["hooks/useRestoPlanDb.ts"]
    end

    subgraph UI["UI Components"]
        direction TB
        EMP_VIEW["PlanningByEmployeeView.tsx"]
        ROLE_VIEW["PlanningByRoleView.tsx / MonthOverviewView.tsx"]
        DETAIL["EmployeeDetailDrawer.tsx"]
        IMP_MODAL["ImportExportModal.tsx"]
        OTHER_UI["Team / Stats / Settings / Modals / Drawers"]
    end

    subgraph DOMAIN["Domain Layer"]
        direction TB
        ABS["domain/absences.ts"]
        ANA["domain/analytics.ts"]
        SCHED["domain/scheduler.ts"]
    end

    subgraph STORAGE["Persistence Layer"]
        direction TB
        DB["storage/database.ts (Dexie.js)"]
        IMP["storage/importExport.ts"]
        DEF["data/defaults.ts"]
    end

    subgraph CORE["Pure Foundations"]
        direction TB
        TIME["utils/time.ts (DAYS + date helpers)"]
        TYPES["types.ts"]
    end

    MAIN --> APP
    APP --> HOOK
    APP --> EMP_VIEW
    APP --> ROLE_VIEW
    APP --> DETAIL
    APP --> IMP_MODAL
    APP --> OTHER_UI
    APP --> ANA
    APP --> SCHED

    HOOK --> DB
    HOOK --> IMP
    DB --> IMP
    DB --> DEF
    IMP --> DEF

    EMP_VIEW --> ABS
    EMP_VIEW --> ANA
    DETAIL --> ABS
    IMP_MODAL --> IMP
    SCHED --> ANA
    SCHED --> ABS
    ANA --> ABS

    ABS --> TYPES
    ANA --> TIME
    SCHED --> TIME
    DB --> TIME
    DEF --> TIME
    TIME --> TYPES

    classDef entry fill:#1d4ed8,stroke:#93c5fd,color:#ffffff
    classDef ui fill:#334155,stroke:#94a3b8,color:#f8fafc
    classDef domain fill:#0f766e,stroke:#5eead4,color:#ffffff
    classDef storage fill:#6d28d9,stroke:#c4b5fd,color:#ffffff
    classDef core fill:#b45309,stroke:#fcd34d,color:#ffffff

    class MAIN,APP,HOOK entry
    class EMP_VIEW,ROLE_VIEW,DETAIL,IMP_MODAL,OTHER_UI ui
    class ABS,ANA,SCHED domain
    class DB,IMP,DEF storage
    class TIME,TYPES core
```

## 4. Data Model (`src/types.ts`)

All persisted application state lives in a single `Database` structure:

| Collection         | Type                        | Key Fields                                                                                           |
| ------------------ | --------------------------- | ---------------------------------------------------------------------------------------------------- |
| `settings`         | `Settings`                  | `id`, `operationMode` (`COUPURE` / `CONTINU` / `MIXTE`), rest rules, `scheduleConfig`                |
| `roles`            | `Role[]`                    | `id`, `name`, `department` (`SALLE` / `CUISINE`), `color`, `sortOrder`                               |
| `employees`        | `Employee[]`                | `id`, `status` (`CONTRACT` / `EXTRA`), hour caps, ranked `skills`, `active`                          |
| `shifts`           | `Shift[]`                   | `id`, `weekKey`, `date`, `service` (`MIDI` / `SOIR`), `employeeId`, `roleId`, `status`               |
| `absences`         | `Absence[]`                 | `id`, `employeeId`, `type` (`CONGE_PAYE` / `MALADIE` / `REPOS_EXC`), `startDate`, `endDate`, `note?` |
| `unavailabilities` | `RecurringUnavailability[]` | `id`, `employeeId`, `dayOfWeek` (`0`..`6`), `service` (`MIDI` / `SOIR`), `note?`                     |

## 5. Persistence, Migration & Snapshots

Managed by [`src/storage/database.ts`](./src/storage/database.ts) and [`src/hooks/useRestoPlanDb.ts`](./src/hooks/useRestoPlanDb.ts):

- **IndexedDB database**: `restoplan_indexeddb` (Dexie v1) with indexed tables for `settings`, `roles`, `employees`, `shifts` (`[employeeId+date]` compound index), `absences`, `unavailabilities`, `snapshots`, and `meta`.
- **Legacy migration**: On first load when IndexedDB is empty, `loadDatabaseAsync()` checks `localStorage["restoplan_db_v2"]`, validates the payload via `validateDatabasePayload()`, migrates it into Dexie, and saves an initial automatic snapshot.
- **First-run onboarding**: When IndexedDB is empty and no legacy `localStorage` data exists, `loadDatabaseAsync()` returns `{ database: createEmptyDatabase(), needsOnboarding: true }` without seeding demo records. `OnboardingWizard` lets users configure restaurant name/mode/hours, roles, and optional first employees (or start with `0` employees), import an existing JSON backup, or explicitly opt into demo data. Completion is tracked via `meta["onboarding_completed"] = "true"`.
- **Snapshots**: Up to `15` rotating `DatabaseSnapshot` entries (`MAX_SNAPSHOTS = 15`). Snapshots are created automatically before:
  - JSON import (replace or merge)
  - Reset / reopen onboarding wizard
  - Snapshot restore
  - Automatic week planning (`autoPlanWeek`)
  - Manual snapshot creation from `ImportExportModal`
- **Hydration safety**: `useRestoPlanDb` guards persistence with `skipNextPersistRef` so the initial default state never overwrites persisted IndexedDB data before hydration completes.

## 6. JSON Import / Export

Implemented in [`src/storage/importExport.ts`](./src/storage/importExport.ts) and exposed via [`src/components/ImportExportModal.tsx`](./src/components/ImportExportModal.tsx):

- **Validation**: `parseImportJsonText()` parses JSON and verifies root object shape, array types, and required identifiers (`id`, `date` on shifts, `employeeId`/`startDate`/`endDate` on absences, `employeeId` on unavailabilities). Errors are surfaced explicitly to the user.
- **Modes**:
  - `merge`: merges each collection by `id` (updates matching IDs, appends new ones, preserves existing records).
  - `replace`: replaces the full database after creating a backup snapshot.

## 7. Absences, Unavailabilities & Scheduling Rules

Centralized in [`src/domain/absences.ts`](./src/domain/absences.ts):

- **Date-range absences**: Inclusive comparison (`startDate <= dateIso && dateIso <= endDate`). Supported types: `CONGE_PAYE` (`CP`), `MALADIE` (`AM`), `REPOS_EXC` (`RE`).
- **Recurring unavailabilities**: Matched by `(employeeId, dayOfWeek, service)`. Displayed as `IND` on empty cells.
- **Scheduler integration** ([`src/domain/scheduler.ts`](./src/domain/scheduler.ts)): Both `autoPlanWeek` and `fillGapsWithExtras` skip candidates for which `isEmployeeBlockedOnSlot()` returns `true`.
- **Analytics integration** ([`src/domain/analytics.ts`](./src/domain/analytics.ts)): Any `WORKED` shift overlapping an absence or recurring unavailability emits an `ERROR` alert (`id: absence_conflict_<shiftId>`) displayed in `AlertsDrawer`, `EmployeeDetailDrawer`, and visually flagged on the shift card.

## 8. Drag & Drop (`@dnd-kit/core`)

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

## 9. Testing Strategy

Unit tests run with Vitest (`npm test`):

- `src/domain/__tests__/absences.test.ts` — inclusive absence ranges, recurring unavailabilities, and strict `validateShiftDrop` rules.
- `src/domain/__tests__/scheduler.test.ts` — `autoPlanWeek` and `fillGapsWithExtras` respecting blocked slots, plus `computeAnalytics` conflict alerts.
- `src/storage/__tests__/importExport.test.ts` — invalid JSON rejection, missing ID rejection, valid payload counts, `merge`, and `replace` semantics.
