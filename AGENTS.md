# RestoPlan — Agent & Engineering Guide

## Overview

RestoPlan is a local-first restaurant staff scheduling SPA (React 18, TypeScript strict, Vite 6, Tailwind CSS 4, Dexie.js / IndexedDB, `@dnd-kit/core`, Vitest). All data lives in the browser; there is no backend.

## Commands

- `npm run dev` — Start Vite dev server
- `npm run typecheck` — TypeScript check (`tsc --noEmit`)
- `npm run lint` — ESLint (`typescript-eslint` + `react-hooks`)
- `npm test` — Run Vitest unit & invariant suite (`vitest run`)
- `npm run build` — Full project-references check (`tsc -b`) + production bundle (`vite build`)

## Architecture & Boundaries

- `src/types.ts` and `src/utils/time.ts` are pure leaf modules (zero domain or UI imports).
- `src/domain/` (`scheduler.ts`, `shiftBook.ts`, `analytics.ts`, `absences.ts`) contains pure business logic. Never import React or storage code from `domain/`.
- `src/storage/` (`database.ts`, `importExport.ts`) owns Dexie persistence, snapshots, and versioned JSON import/export (`EXPORT_SCHEMA_VERSION`).
- `src/hooks/` (`useRestoPlanDb`, `useUndoableDb`, `useToast`, `usePlanningActions`, `useTeamActions`, `useSettingsActions`) orchestrates state, persistence, undo history, and domain actions.
- `src/components/` contains pure/memoized views and accessible `<dialog>`-based modals (`Modal.tsx`, `ConfirmDialog.tsx`).
- Dependency graph must remain acyclic. Verify with `graph-it scan && graph-it tool scan_dead_code`.

## Coding Conventions

- **Strict TypeScript**: zero `any`; `unknown` only at untrusted I/O boundaries (JSON parsing) with immediate type-guard narrowing.
- **No silent fallbacks**: surface persistence or validation errors to the UI (`StorageErrorBanner` / `ToastView`), never swallow them silently.
- **Destructive actions**: guard with `ConfirmDialog`, record an undo point (`pushUndo`), and snapshot IndexedDB when overwriting schedules.
- **Accessibility**: all modals/drawers use `<Modal>` (`<dialog>`), icon buttons carry `aria-label`, and DnD supports `KeyboardSensor`.
- **Language**: all code, comments, identifiers, docs, and commits in English; user-facing UI strings in French.
