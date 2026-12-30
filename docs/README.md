# RestoPlan Documentation

Welcome to the local documentation for **RestoPlan**, a local-first restaurant staff scheduling SPA built with React 18, TypeScript (strict), Vite 6, Tailwind CSS 4, Dexie.js (IndexedDB), `@dnd-kit/core`, and Vitest.

## Table of Contents

1. [Architecture & Dependency Flow](./architecture.md) — Layer boundaries, module map, hooks orchestration, and acyclic dependency diagram.
2. [Data Model & Persistence](./data-model-and-persistence.md) — TypeScript contracts, Dexie IndexedDB schema, metadata flags (locks & publication), snapshots, and JSON import/export.
3. [Scheduling, Rules & Analytics](./scheduling-and-rules.md) — Auto-scheduler, French HCR labour rules, absences, recurring unavailabilities, alerts, and strict drag-and-drop validation.
4. [UI/UX, Views & Theming](./ui-ux-and-theming.md) — Sidebar navigation, unified top toolbar, Day/Week/Month views, unassigned-slot drag-and-drop, light/dark semantic tokens, accessibility, and printing.

## Quick Commands

| Command             | Purpose                                                              |
| ------------------- | -------------------------------------------------------------------- |
| `npm run dev`       | Start Vite dev server                                                |
| `npm run typecheck` | Type-check with `tsc --noEmit`                                       |
| `npm run lint`      | Run ESLint (`typescript-eslint` + `react-hooks`)                     |
| `npm test`          | Run Vitest unit & invariant suite (`107` tests across `6` files)     |
| `npm run build`     | Type-check project references (`tsc -b`) and build production bundle |

## Repository Conventions

- **Strict TypeScript**: zero `any`; `unknown` only at untrusted I/O boundaries (JSON parsing) with immediate type-guard narrowing.
- **No silent fallbacks**: persistence and validation errors surface explicitly through `StorageErrorBanner` and `ToastView`.
- **Language**: code, comments, identifiers, docs, and commits in English; user-facing UI strings in French.
- **Acyclic graph**: `src/types.ts` and `src/utils/time.ts` are pure leaf modules; `src/domain/` never imports React or storage code.
