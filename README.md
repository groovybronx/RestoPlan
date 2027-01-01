# RestoPlan

Local-first restaurant staff scheduling app. Plan weekly shifts per employee or per role, auto-generate schedules that respect French HCR labour rules (daily/weekly rest, max hours), track absences, and review coverage and hours statistics. All data stays in the browser (IndexedDB).

## Features

- **Multi-period planning**: daily hourly timeline (`08h → 04h`), weekly planning by employee (drag & drop via `@dnd-kit/core`, per-employee visibility toggles with `Tout` / `Aucun` quick filters and dynamic footer totals) and by role, plus a monthly coverage overview.
- **Team & extras workspace**: table view by default (with cards toggle), multi-criteria filters & sorting, period-scaled planned vs. contract hours and deltas (`Jour` / `Semaine` / `Mois`), ranked skills, per-employee recurring fixed schedules (`fixedSchedule`), and individual schedule export/print.
- **Week templates & annual seasons**: drag-and-drop **Template Studio** to design reusable hybrid week templates (by role, custom shift times, per-slot open/closed overrides, optional pre-assigned staff), live preview before replacing a week, and a **52-week Annual Seasons Calendar** with contract-capacity vs. staffing-need forecasting.
- **Auto-scheduler**: `autoPlanWeek`, `fillGapsWithExtras`, `copyPreviousWeekShifts` (propagating exact template shift times).
- **Labour rules**: minimum daily rest between evening and lunch services, weekly rest days (optionally consecutive), max hours per day/week, contract hours vs. extras.
- **Operation modes**: `COUPURE` (split shift), `CONTINU`, `MIXTE`.
- **Absences**: paid leave, sick leave, exceptional rest; drops on blocked slots are rejected.
- **Alerts and statistics**: hours per employee, contract vs. extra hours, role coverage.
- **Storage**: Dexie/IndexedDB, snapshots, JSON import (replace or merge by ID) and export, one-time migration from legacy `localStorage`.
- **Onboarding wizard**: empty start in 3 steps, JSON import, or optional demo data.

## Tech Stack

React 18 · TypeScript (strict) · Vite 6 · Tailwind CSS 4 · Dexie 4 · Zod 4 · @dnd-kit · lucide-react · Vitest · Playwright

## Getting Started

Requires Node.js 20+ (CI runs on Node 22).

```bash
npm install
npm run dev
```

| Command             | Purpose                                 |
| ------------------- | --------------------------------------- |
| `npm run dev`       | Start the Vite dev server               |
| `npm run typecheck` | Type-check with `tsc --noEmit`          |
| `npm run lint`      | Lint TypeScript & React Hooks (ESLint)  |
| `npm test`          | Run the Vitest suite                    |
| `npm run test:e2e`  | Run Playwright E2E critical flows       |
| `npm run build`     | Type-check project references and build |
| `npm run preview`   | Serve the production build locally      |

## Project Structure

```text
src/
├── App.tsx            # Top-level orchestrator (tabs, modals, handlers)
├── types.ts           # Shared domain and UI contracts
├── data/              # Seed data and default settings
├── domain/            # Pure business logic: scheduler, analytics, absences, weekTemplates
├── storage/           # Dexie schema, JSON import/export validation
├── hooks/             # State, Dexie persistence, derived planning metrics, undo/redo, actions
├── styles/            # Semantic light/dark/print CSS tokens & JS role palette
├── utils/             # Pure leaf helpers: time, composite keys, labels, and color palette
└── components/        # Views, feature sub-modules (planning, templates, team, settings, onboarding, employee-drawer), modals and drawers
```

The dependency graph is acyclic: `types.ts` and `utils/time.ts` are leaf foundations, `domain/` and `storage/` never import UI code. See [ARCHITECTURE.md](./ARCHITECTURE.md) for diagrams and data flow.

## Documentation

- **[Notice d'utilisation (FR)](./docs/GUIDE_UTILISATEUR.md)** — End-user guide with screenshots covering the interface, planning workflows, employee visibility filters, seasonal templates, HCR rules, and backups.
- **[Documentation Index](./docs/README.md)** — Architecture, data model & persistence, scheduling rules, and UI/UX theming guides.
- **[ARCHITECTURE.md](./ARCHITECTURE.md)** — Technical overview, dependency diagram, and project layout.
- **[CHANGELOG.md](./CHANGELOG.md)** — Chronological release/PR history and Dexie schema evolution (`v1 → v4`).

## Data and Privacy

Everything is stored locally in IndexedDB. Use **Import / Export** to back up, move between browsers, or merge data. Clearing site data erases the database, so export regularly.

## Testing

`npm test` runs 220 Vitest unit and invariant tests across 19 files covering the auto-scheduler (including 61 seeded property scenarios), week templates & annual capacity forecasting, analytics & HCR alerts, absence & fixed-schedule rules, utility helpers (`time`, `keys`, `labels`), default seed integrity, storage type guards, Zod-validated versioned JSON import/export, derived planning state, and pure UI view helpers (`planning`, `employee-drawer`, `onboarding`, `team`).

`npm run test:e2e` runs 5 Playwright end-to-end tests (`e2e/critical-flows.spec.ts`) in Chromium covering demo onboarding & IndexedDB persistence across reload, shift deletion & undo, week publish/lock guards, navigation across main views, and JSON backup export.

## License

Private project.
