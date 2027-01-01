# Changelog

All notable changes to **RestoPlan** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Because the application has not published tagged Git releases yet, entries are grouped chronologically by date and pull request.

## [Unreleased]

### 2027-01-01

#### Added

- **Day role timeline view (`DayRoleTimelineView`)**: added `src/components/DayRoleTimelineView.tsx` wired to `planningMode === "ROLE"` in `DAY` mode (`AppMainContent.tsx`), with greedy non-overlapping lane packing (`packIntoLanes`), clickable missing-headcount pills (`QuickAssignModal`), conflict/extra/pin indicators, closed-day state, per-role totals, and hourly headcount footer. Reuses `HOURS_AXIS`, `formatAxisHour`, and `getShiftBarGeometry` exported from `DayTimelineView.tsx`.
- Added a step-by-step guide to auto-scheduling inputs, generation phases, candidate selection, and limitations.
- Added Mermaid diagrams to the auto-scheduling guide for generation, candidate checks, and a sample service.

- **Multi-column drag-and-drop in `TemplateStudioView`** ([PR #16](https://github.com/groovybronx/RestoPlan/pull/16)): toggle individual day columns or use quick presets (`Lun–Ven`, `Sam–Dim`, `Tous`, `Effacer`) to assign a role or shift template across multiple open services in a single drag, with live preview and `×N` badge.
- **Per-employee fixed schedules & shift pinning** ([PR #11](https://github.com/groovybronx/RestoPlan/pull/11)): added `Employee.fixedSchedule` with unified weekly grid (`EmployeeFixedScheduleSection`), capture from active week, preview/apply with conflict detection, optional `autoApplyOnAutoSchedule`, and `Shift.isLocked` (`Pin` / `PinOff`) distinct from strict day/week locks.
- **Extended day timeline** ([PR #11](https://github.com/groovybronx/RestoPlan/pull/11)): extended `DayTimelineView` end hour from `02h` to `04h`.
- **Playwright E2E suite** ([PR #15](https://github.com/groovybronx/RestoPlan/pull/15)): added `e2e/critical-flows.spec.ts` (5 critical Chromium flows covering onboarding/reload persistence, shift deletion & undo, publish/lock guards, view navigation, and JSON backup export) wired into GitHub Actions CI.
- **Persistence boundary & sync-readiness** ([PR #15](https://github.com/groovybronx/RestoPlan/pull/15)): introduced `StorageAdapter` (`src/storage/storageAdapter.ts`), switched generated entity IDs to `crypto.randomUUID()`, and added optional `updatedAt` ISO timestamps on core entities.
- **Default open week templates** ([PR #13](https://github.com/groovybronx/RestoPlan/pull/13)): new week templates initialize with all slots open by default.

#### Changed

- **Color token centralization** ([PR #16](https://github.com/groovybronx/RestoPlan/pull/16)): completed centralization of color tokens (`src/utils/colors.ts`, `src/styles/palette.ts`, `src/styles/tokens.css`), adopted `.rp-btn-*` recipes, and passed `operationMode` to `formatServiceLabel()`.
- **Foundation hardening & module decomposition** ([PR #15](https://github.com/groovybronx/RestoPlan/pull/15)):
  - Replaced manual JSON import validation with declarative **Zod v4** schemas (`src/storage/schemas.ts`).
  - Decomposed `scheduler.ts` (`→ scheduler/{rules,restBlocks,operations}.ts`), `usePlanningActions.ts` (`→ planning/`), `TemplateStudioView.tsx`, and `WeekTemplatesModal.tsx` (`→ week-templates/`).
- **Design system tokens & semantic icons** ([PR #13](https://github.com/groovybronx/RestoPlan/pull/13)): centralized semantic feedback badges and added shared `ServiceIcon` (`MIDI`/`SOIR`).
- **Centralized constants & architecture rules** ([PR #12](https://github.com/groovybronx/RestoPlan/pull/12)): extracted hardcoded values into leaf utils (`keys.ts`, `labels.ts`, `colors.ts`), updated `graphit.architecture.json`, and consolidated `ARCHITECTURE.md`.
- **Unified `fixedSchedule` model** ([PR #11](https://github.com/groovybronx/RestoPlan/pull/11)): removed legacy `Employee.fixedRestDays` in favor of explicit `REST` entries in `Employee.fixedSchedule.shifts` (auto-migrated on load/import via `migrateLegacyEmployeeRecord()`), with unified grid styling and skill-filtered role selectors.

#### Fixed

- **Day timeline parity with Week view (`DayTimelineView`)**: synced `DAY` / `EMPLOYEE` view with all information displayed in a Week view column by passing `absences`, `getHalfDayConfig`, `operationMode`, `analytics`, `onToggleShiftLock`, and `onQuickAssignSlot` from `AppMainContent.tsx`. Now renders closed days, full-day and per-service fixed rests and absences (`getEmployeeSlotBlockReason`), editable `REST`/`CP`/`AM` shifts, the `Non assignés` vacant slots row, conflict highlights/icons, `E` extra badges, `Pin`/`PinOff` shift pinning, and daily present headcount in the footer.
- **Audit remediation v2** ([PR #14](https://github.com/groovybronx/RestoPlan/pull/14)): tightened safety guards, persistence error handling, lazy loading, accessibility, and documentation (including Graphify MCP query guidance in `AGENTS.md`).
- **CSS class ordering** ([`7bc2f1f`](https://github.com/groovybronx/RestoPlan/commit/7bc2f1f)): reordered CSS classes on the employee shift template label.

---

### 2026-12-30

#### Added

- **Period-scaled team deltas, employee visibility filters & French user guide** ([PR #10](https://github.com/groovybronx/RestoPlan/pull/10)): scaled contract targets/deltas in `TeamView` across `Jour` / `Semaine` / `Mois`, added per-employee visibility toggles (`Tout` / `Aucun`) with dynamic footer totals in `PlanningByEmployeeView`, added calendar/agenda schedule views in `EmployeeDetailDrawer`, and introduced `docs/GUIDE_UTILISATEUR.md` with screenshots.
- **Week templates & annual seasons** ([PR #8](https://github.com/groovybronx/RestoPlan/pull/8)): added **Dexie schema `v4`** (`weekTemplates` table), drag-and-drop **Template Studio**, live preview before replacing a week (`WeekTemplatesModal`), **52-week Annual Seasons Calendar**, and exact shift-time propagation.
- **Manager enhancements** ([PR #4](https://github.com/groovybronx/RestoPlan/pull/4)): added configurable French HCR labour rules (daily rest, daily amplitude, meal break deduction, consecutive weekly rest), reusable `shiftTemplates` (**Dexie schema `v2`**), smart candidate ranking (`QuickAssignModal`), redesigned `TeamView`, and **Dexie schema `v3`** (removed `unavailabilities` table in favor of per-employee fixed rest days, later migrated to `fixedSchedule`).
- **UI redesign & docs** ([PR #2](https://github.com/groovybronx/RestoPlan/pull/2)): redesigned scheduling workspace with light/dark theme, `DayTimelineView`, per-day locks, week publishing (`meta` flags `locked_dates` / `published_weeks`), `graphit.architecture.json`, and `docs/`.

#### Changed

- **Shared logic mutualization & absence colors** ([PR #9](https://github.com/groovybronx/RestoPlan/pull/9)): mutualized shared helpers/UI components, enhanced absence visibility, and cleaned up color palette tokens.
- **UI component modularization** ([PR #7](https://github.com/groovybronx/RestoPlan/pull/7)): split large views into feature sub-folders (`planning/`, `employee-drawer/`, `onboarding/`, `settings/`, `team/`) and added unit tests for extracted pure view helpers.
- **Architecture upgrade** ([PR #6](https://github.com/groovybronx/RestoPlan/pull/6)): upgraded layer rules (`graphit.architecture.json`), shift templates, and expanded Vitest test coverage.
- **Design tokens & component recipes** ([PR #5](https://github.com/groovybronx/RestoPlan/pull/5)): centralized CSS custom properties in `src/styles/tokens.css`, `.rp-*` recipes in `src/index.css`, and detailed slot block icons/styling.

#### Fixed

- **Audit remediation** ([PR #3](https://github.com/groovybronx/RestoPlan/pull/3)): fixed persistence edge cases, accessibility gaps, domain logic issues, and dark-mode hover/border states.

---

### 2026-12-29

#### Added

- **Initial foundation** ([PR #1](https://github.com/groovybronx/RestoPlan/pull/1)):
  - **Dexie.js / IndexedDB persistence (`v1`)**: `restoplan_indexeddb` with rotating snapshots (`MAX_SNAPSHOTS = 15`) and one-time validated migration from legacy `localStorage` (`restoplan_db_v2`).
  - **Versioned JSON import/export**: introduced `EXPORT_SCHEMA_VERSION = 1` with `merge` and `replace` modes and explicit persistence error surfacing (`StorageErrorBanner`, `ToastView`).
  - **Absences & Drag-and-Drop**: inclusive date-range absences, strict `validateShiftDrop()` rules, and `@dnd-kit/core` integration with keyboard support.
  - **Indexed scheduler & analytics**: introduced `ShiftBook` ledger and property-based invariant tests (`schedulerInvariants.test.ts`).
  - **Accessible UI & Undo/Redo**: `<dialog>`-based `Modal` and `ConfirmDialog`, `useUndoableDb` (`MAX_UNDO_LEVELS = 20`), empty-start 3-step `OnboardingWizard`, and `App.tsx` split.
  - **Tooling & CI**: ESLint, GitHub Actions CI (`.github/workflows/ci.yml`), `README.md`, `AGENTS.md`, and `ARCHITECTURE.md`.

## Dexie Schema History (`restoplan_indexeddb`)

| Version | Change                                                                                                                                      |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `v1`    | Initial tables: `settings`, `roles`, `employees`, `shifts`, `absences`, `unavailabilities`, `snapshots`, `meta`.                            |
| `v2`    | Added `shiftTemplates`.                                                                                                                     |
| `v3`    | Removed `unavailabilities` (`unavailabilities: null`), replaced by per-employee fixed rest days (subsequently migrated to `fixedSchedule`). |
| `v4`    | Added `weekTemplates` for reusable hybrid week templates and annual season assignments.                                                     |
