# RestoPlan

Local-first restaurant staff scheduling app. Plan weekly shifts per employee or per role, auto-generate schedules that respect French HCR labour rules (daily/weekly rest, max hours), track absences, and review coverage and hours statistics. All data stays in the browser (IndexedDB).

## Features

- **Weekly planning** by employee (drag & drop via `@dnd-kit/core`) and by role, plus a monthly coverage overview.
- **Week templates & annual seasons**: drag-and-drop **Template Studio** to design reusable hybrid week templates (by role, custom shift times, per-slot open/closed overrides, optional pre-assigned staff), live preview before replacing a week, and a **52-week Annual Seasons Calendar** with contract-capacity vs. staffing-need forecasting.
- **Auto-scheduler**: `autoPlanWeek`, `fillGapsWithExtras`, `copyPreviousWeekShifts` (propagating exact template shift times).
- **Labour rules**: minimum daily rest between evening and lunch services, weekly rest days (optionally consecutive), max hours per day/week, contract hours vs. extras.
- **Operation modes**: `COUPURE` (split shift), `CONTINU`, `MIXTE`.
- **Absences**: paid leave, sick leave, exceptional rest, recurring unavailabilities; drops on blocked slots are rejected.
- **Alerts and statistics**: hours per employee, contract vs. extra hours, role coverage.
- **Storage**: Dexie/IndexedDB, snapshots, JSON import (replace or merge by ID) and export, one-time migration from legacy `localStorage`.
- **Onboarding wizard**: empty start in 3 steps, JSON import, or optional demo data.

## Tech Stack

React 18 · TypeScript (strict) · Vite 6 · Tailwind CSS 4 · Dexie 4 · @dnd-kit · lucide-react · Vitest

## Getting Started

Requires Node.js 20+.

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
├── utils/             # Date and duration helpers
└── components/        # Views, feature sub-modules (planning, templates, team, settings, onboarding, employee-drawer), modals and drawers
```

The dependency graph is acyclic: `types.ts` and `utils/time.ts` are leaf foundations, `domain/` and `storage/` never import UI code. See [ARCHITECTURE.md](./ARCHITECTURE.md) for diagrams and data flow.

## Data and Privacy

Everything is stored locally in IndexedDB. Use **Import / Export** to back up, move between browsers, or merge data. Clearing site data erases the database, so export regularly.

## Testing

`npm test` runs 189 Vitest unit and invariant tests across 14 files covering the auto-scheduler (including 61 seeded property scenarios), week templates & annual capacity forecasting, analytics & HCR alerts, absence & fixed-rest rules, time utilities, versioned JSON import/export validation, derived planning state, and pure UI view helpers (`planning`, `employee-drawer`, `onboarding`, `team`). DOM/JSX rendering and IndexedDB schema migrations are not yet covered by automated tests.

## License

Private project.
