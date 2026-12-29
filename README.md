# RestoPlan

Local-first restaurant staff scheduling app. Plan weekly shifts per employee or per role, auto-generate schedules that respect French HCR labour rules (daily/weekly rest, max hours), track absences, and review coverage and hours statistics. All data stays in the browser (IndexedDB).

## Features

- **Weekly planning** by employee (drag & drop via `@dnd-kit/core`) and by role, plus a monthly coverage overview.
- **Auto-scheduler**: `autoPlanWeek`, `fillGapsWithExtras`, `copyPreviousWeekShifts`.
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
├── domain/            # Pure business logic: scheduler, analytics, absences
├── storage/           # Dexie schema, JSON import/export validation
├── hooks/             # useRestoPlanDb (hydration, persistence, snapshots)
├── utils/             # Date and duration helpers
└── components/        # Views, modals and drawers
```

The dependency graph is acyclic: `types.ts` and `utils/time.ts` are leaf foundations, `domain/` and `storage/` never import UI code. See [ARCHITECTURE.md](./ARCHITECTURE.md) for diagrams and data flow.

## Data and Privacy

Everything is stored locally in IndexedDB. Use **Import / Export** to back up, move between browsers, or merge data. Clearing site data erases the database, so export regularly.

## Testing

`npm test` runs 102 Vitest unit and invariant tests covering the auto-scheduler (including 60 seeded property scenarios), analytics & HCR alerts, absence rules, time utilities, and versioned JSON import/export validation. UI components and IndexedDB storage migration are not yet covered by automated tests.

## License

Private project.
