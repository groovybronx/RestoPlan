# UI/UX, Views & Theming

RestoPlan uses a light-first scheduling workspace inspired by modern restaurant ops tools, with full dark-mode parity.

## Navigation Shell

- **`src/components/AppSidebar.tsx`**: slim icon sidebar (`Planning`, `Équipe`, `Stats`, `Paramètres`) with restaurant tooltip and bottom theme toggle (`Sun` / `Moon`).
- **`src/components/PeriodToolbar.tsx`**: sticky single top toolbar (`z-40` so overflow menus always layer above sticky table headers):
  - Left: date range stepper (`< label >`), `Semaine XX` badge, week lock/publish indicator.
  - Center: `Jour | Semaine | Mois` segmented tabs.
  - Right: `Undo`, `Redo`, `Auto-planifier`, `Alertes` counter pill, overflow menu (`⋮`: `Combler Extras`, `Copier semaine précédente`, `Sauvegardes & Import/Export`, `Exporter JSON`, `Imprimer`, `Assistant de configuration`), and primary `Publier le planning` / `Publié · Brouillon` CTA.

## Planning Views

- **`src/components/PlanningByEmployeeView.tsx`** (`WEEK` / `EMPLOYEE`):
  - Corner `Employés | Postes` toggle.
  - `Non assignés` row at the top displaying `understaffedSlots`; chips are clickable (`QuickAssignModal`) and draggable onto employees.
  - One cell per day per employee with stacked pastel shift cards (left role accent bar, start–end time, duration, `Sun`/`Moon` Midi/Soir icon, conflict `!` badge, hover `+` action on empty unlocked cells).
  - Department-tinted initials avatars (`SALLE` sky / `CUISINE` amber).
  - Per-day lock/unlock toggle (`Lock` / `LockOpen`).
  - Sticky right `Total` column showing worked hours (`HHhMM`) and delta vs weekly contract (`+`/`-`/`OK`/`Extra`).
  - Sticky bottom `Heures travaillées` footer showing daily headcount, daily hours, and grand week total.
- **`src/components/PlanningByRoleView.tsx`** (`WEEK` / `ROLE`): role-centric matrix with quick-assign buttons for understaffed slots and per-day locks.
- **`src/components/DayTimelineView.tsx`** (`DAY`): hourly timeline (`08h → 02h`) with proportionally positioned shift bars, click-to-create/edit, per-day lock toggle, and hourly headcount footer.
- **`src/components/MonthOverviewView.tsx`** (`MONTH`): monthly calendar overview jumping straight into any week.

## Theming & Contrast (`src/index.css`, `src/hooks/useTheme.ts`)

- Tailwind CSS v4 with `@custom-variant dark (&:where(.dark, .dark *));`.
- Theme preference (`"light"` default or `"dark"`) is persisted in `localStorage["restoplan_theme"]` and toggles the `.dark` class on `<html>`.
- Semantic CSS custom properties (`--rp-bg-app`, `--rp-bg-surface`, `--rp-bg-subtle`, `--rp-bg-muted`, `--rp-bg-hover`, `--rp-border`, `--rp-text-primary`, `--rp-text-secondary`, `--rp-text-muted`, `--rp-today-bg`) drive core surfaces.
- `STATUS_META` (`src/data/defaults.ts`) and alert/modal surfaces use high-contrast text in light mode (`*-800`/`*-900`) paired with `dark:*` variants.

## Accessibility & Print

- All modals and drawers use `src/components/Modal.tsx` (`<dialog>`).
- Icon-only controls carry descriptive `aria-label` attributes.
- Drag & drop supports both `PointerSensor` (6px activation distance) and `KeyboardSensor`.
- `@media print` forces light mode, hides `.no-print` chrome (sidebar, toolbar, lock icons), and renders `.print-clean` tables.
