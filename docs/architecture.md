# Architecture & Dependency Flow

RestoPlan keeps a strict, acyclic layered architecture with pure domain logic decoupled from React UI and browser persistence.

## Layer Map

| Layer                 | Directory / Files                                                                                                                                      | Responsibility                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Entry & Orchestration | `src/main.tsx`, `src/App.tsx`                                                                                                                          | Mounts React, coordinates active tab/period/planning mode, modal state, and action wiring                    |
| Hooks                 | `src/hooks/useRestoPlanDb.ts`, `usePlanningActions.ts`, `useTeamActions.ts`, `useSettingsActions.ts`, `useUndoableDb.ts`, `useTheme.ts`, `useToast.ts` | State hydration, Dexie persistence, undo/redo history, lock/publish guards, theme preference, toast feedback |
| UI Components         | `src/components/*.tsx`                                                                                                                                 | Pure/memoized views, navigation shell, and accessible `<dialog>` modals/drawers                              |
| Domain                | `src/domain/scheduler.ts`, `analytics.ts`, `absences.ts`, `shiftBook.ts`                                                                               | Pure business logic for scheduling, labour rules, conflict detection, and shift export text                  |
| Persistence           | `src/storage/database.ts`, `src/storage/importExport.ts`, `src/data/defaults.ts`                                                                       | Dexie IndexedDB wrapper, legacy `localStorage` migration, rotating snapshots, strict JSON import/export      |
| Pure Foundations      | `src/types.ts`, `src/utils/time.ts`                                                                                                                    | Shared types, calendar/date helpers, duration formatting, ISO week key & week number helpers                 |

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
        VIEWS["DayTimelineView / PlanningByEmployeeView / PlanningByRoleView / MonthOverviewView"]
        MODALS["ShiftModal / QuickAssignModal / EmployeeDetailDrawer / AlertsDrawer / ImportExportModal"]
    end

    subgraph DOMAIN["Pure Domain"]
        direction TB
        SCHED["scheduler.ts"]
        ANA["analytics.ts"]
        ABS["absences.ts"]
    end

    subgraph STORAGE["Persistence"]
        direction TB
        DB["database.ts (Dexie)"]
        IMP["importExport.ts"]
        DEF["data/defaults.ts"]
    end

    subgraph CORE["Leaf Foundations"]
        direction TB
        TIME["utils/time.ts"]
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
    MODALS --> IMP
    SCHED --> ANA
    SCHED --> ABS
    ANA --> ABS
    DB --> IMP
    DB --> DEF
    IMP --> DEF
    ABS --> TYPES
    ANA --> TIME
    SCHED --> TIME
    DB --> TIME
    TIME --> TYPES
```

## Undo / Redo & Safety Guards

- `src/hooks/useUndoableDb.ts` keeps an in-memory stack (`MAX_UNDO_LEVELS = 20`) supporting both `undo()` and `redo()` with reactive `canUndo` / `canRedo` flags.
- Destructive actions (`autoPlanWeek`, employee deletion) require confirmation via `src/components/ConfirmDialog.tsx`.
- `autoPlanWeek` creates an IndexedDB snapshot before replacing week shifts and cancels cleanly if the snapshot fails.
