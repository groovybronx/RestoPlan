# RestoPlan Documentation

Welcome to the local documentation for **RestoPlan**, a local-first restaurant staff scheduling SPA built with React 18, TypeScript (strict), Vite 6, Tailwind CSS 4, Dexie.js (IndexedDB), `@dnd-kit/core`, and Vitest.

## Table of Contents

1. [Architecture & Technical Reference](../ARCHITECTURE.md) — Layer boundaries, project structure, enforced Graph-It architecture rules, hooks orchestration, and acyclic dependency diagram.
2. [Data Model & Persistence](./data-model-and-persistence.md) — TypeScript contracts, Dexie IndexedDB schema (`v4`), shift templates, week templates, metadata flags (locks & publication), snapshots, and versioned JSON import/export.
3. [Scheduling, Rules & Analytics](./scheduling-and-rules.md) — Auto-scheduler, configurable French HCR labour rules (rest, amplitude, meal breaks), absences, per-employee fixed schedules (`fixedSchedule`), smart candidate ranking, alerts, and strict drag-and-drop validation.
4. [UI/UX, Views & Theming](./ui-ux-and-theming.md) — Sidebar navigation, unified top toolbar, Day/Week/Month views, Team/Settings/Onboarding views, shift templates, centralized design tokens (`tokens.css` / `palette.ts`), component recipes, accessibility, and printing.
5. [Notice d'utilisation (FR)](./GUIDE_UTILISATEUR.md) — End-user guide covering the interface, planning workflows, employee visibility filters, auto-scheduling, seasonal templates, HCR rules, backups, and printing.
6. [Changelog](../CHANGELOG.md) — Chronological history of features, refactors, fixes, and Dexie schema migrations (`v1 → v4`).
7. [How auto-scheduling generates a week](./auto-scheduling.md) — Inputs, generation phases, candidate selection, examples, and limitations.

## Quick Commands

| Command             | Purpose                                                              |
| ------------------- | -------------------------------------------------------------------- |
| `npm run dev`       | Start Vite dev server                                                |
| `npm run typecheck` | Type-check with `tsc --noEmit`                                       |
| `npm run lint`      | Run ESLint (`typescript-eslint` + `react-hooks`)                     |
| `npm test`          | Run Vitest unit & invariant suite (`src/**/__tests__/*.test.ts`)     |
| `npm run test:e2e`  | Run Playwright E2E critical flows in Chromium (`e2e/`)               |
| `npm run build`     | Type-check project references (`tsc -b`) and build production bundle |

## Repository Conventions

- **Strict TypeScript**: zero `any`; `unknown` only at untrusted I/O boundaries (JSON parsing) with immediate type-guard narrowing.
- **No silent fallbacks**: persistence and validation errors surface explicitly through `StorageErrorBanner` and `ToastView`.
- **Language**: code, comments, identifiers, docs, and commits in English; user-facing UI strings in French.
- **Acyclic graph**: `src/types.ts`, `src/utils/{time,keys,labels,colors}.ts`, and `src/styles/palette.ts` are pure leaf modules; `src/domain/` never imports React or storage code; layer rules are codified in `graphit.architecture.json`.
- **CI**: GitHub Actions (`.github/workflows/ci.yml`, Node 22) runs `typecheck`, `lint`, `test`, `build`, and `test:e2e`.
