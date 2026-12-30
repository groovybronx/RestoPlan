# Architecture & Dependency Flow

RestoPlan keeps a strict, acyclic layered architecture with pure domain logic decoupled from React UI and browser persistence.

## Layer Map

| Layer                 | Directory / Files                                                                                                                                                                    | Responsibility                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry & Orchestration | `src/main.tsx`, `src/App.tsx`                                                                                                                                                        | Mounts React, coordinates active tab/period/planning mode, modal state, and action wiring                                                       |
| Hooks                 | `src/hooks/useRestoPlanDb.ts`, `usePlanningDerivedState.ts`, `usePlanningActions.ts`, `useTeamActions.ts`, `useSettingsActions.ts`, `useUndoableDb.ts`, `useTheme.ts`, `useToast.ts` | State hydration, Dexie persistence, derived planning metrics, undo/redo history, lock/publish guards, theme preference, toast feedback          |
| UI Components         | `src/components/` (`AppMainContent.tsx`, `AppOverlays.tsx`, views, modals/drawers, and feature sub-folders `planning/`, `employee-drawer/`, `onboarding/`, `settings/`, `team/`)     | Pure/memoized views, navigation shell, feature sub-modules, and accessible `<dialog>` modals/drawers                                            |
| Domain                | `src/domain/scheduler.ts`, `analytics.ts`, `absences.ts`, `assignment.ts`, `shiftBook.ts`                                                                                            | Pure business logic for scheduling, indexed shift ledger (`ShiftBook`), configurable HCR rules, conflict detection, and smart candidate ranking |
| Persistence           | `src/storage/database.ts`, `src/storage/importExport.ts`, `src/data/defaults.ts`                                                                                                     | Dexie IndexedDB (`v3`) wrapper, legacy `localStorage` migration, rotating snapshots, versioned strict JSON import/export                        |
| Styling & Tokens      | `src/styles/tokens.css`, `src/styles/palette.ts`, `src/index.css`                                                                                                                    | Centralized light/dark/print CSS variables, Tailwind v4 `@theme inline` bridge, JS role palette, `.rp-*` recipes                                |
| Pure Foundations      | `src/types.ts`, `src/utils/time.ts`                                                                                                                                                  | Shared types, calendar/date helpers, duration/meal-break/amplitude calculations, ISO week key & week number helpers                             |

## Dependency Diagram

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
        VIEWS["Planning / DayTimeline / MonthOverview / Team / Stats / Settings"]
        MODALS["ShiftModal / QuickAssignModal / EmployeeDetailDrawer / AlertsDrawer / ImportExportModal / OnboardingWizard"]
    end

    subgraph DOMAIN["Pure Domain"]
        direction TB
        SCHED["scheduler.ts"]
        ANA["analytics.ts"]
        ASSIGN["assignment.ts"]
        ABS["absences.ts"]
        BOOK["shiftBook.ts"]
    end

    subgraph STORAGE["Persistence"]
        direction TB
        DB["database.ts (Dexie v3)"]
        IMP["importExport.ts"]
        DEF["data/defaults.ts"]
    end

    subgraph CORE["Leaf Foundations & Tokens"]
        direction TB
        TIME["utils/time.ts"]
        PALETTE["styles/palette.ts"]
        TYPES["types.ts"]
    end

    APP --> HOOKS
    APP --> SHELL
    APP --> VIEWS
    APP --> MODALS
    HOOKS --> DB
    HOOKS --> IMP
    HOOKS --> SCHED
    APP --> ANA
    VIEWS --> ABS
    VIEWS --> ANA
    VIEWS --> PALETTE
    MODALS --> ASSIGN
    MODALS --> ABS
    MODALS --> PALETTE
    SCHED --> ANA
    SCHED --> ABS
    SCHED --> BOOK
    ASSIGN --> ABS
    ASSIGN --> TIME
    ANA --> ABS
    BOOK --> TIME
    DB --> IMP
    DB --> DEF
    IMP --> DEF
    ABS --> TYPES
    ANA --> TIME
    SCHED --> TIME
    DB --> TIME
    TIME --> TYPES
```

## Enforced Architecture Rules (`graphit.architecture.json`)

Layer boundaries are verified with `graph-it check-architecture` against `graphit.architecture.json` (0 cycles across 81 indexed files / 258 import references, 0 violations across all 7 rules):

- `types-are-leaf`: `src/types.ts` cannot import any higher layer.
- `utils-only-types`: `src/utils/**` may only depend on `src/types.ts`.
- `data-no-upward-imports`: `src/data/**` cannot import domain, storage, hooks, or UI.
- `domain-pure`: `src/domain/**` cannot import storage, hooks, components, or entry files.
- `storage-no-ui-or-domain`: `src/storage/**` cannot import domain, hooks, or UI.
- `hooks-no-ui`: `src/hooks/**` cannot import UI components or `App.tsx`.
- `components-no-storage-or-entry`: UI components (`src/components/**`) must access persistence through hooks/`App.tsx` rather than importing `src/storage/**` directly.

## Undo / Redo & Safety Guards

- `src/hooks/useUndoableDb.ts` keeps an in-memory stack (`MAX_UNDO_LEVELS = 20`) supporting both `undo()` and `redo()` with reactive `canUndo` / `canRedo` flags.
- Destructive actions (`autoPlanWeek`, employee deletion) require confirmation via `src/components/ConfirmDialog.tsx`.
- `autoPlanWeek` creates an IndexedDB snapshot before replacing week shifts and cancels cleanly if the snapshot fails.
