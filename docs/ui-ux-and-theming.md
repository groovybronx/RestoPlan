# UI/UX, Views & Theming

RestoPlan uses a light-first scheduling workspace inspired by modern restaurant ops tools, with full dark-mode parity and centralized design tokens.

## Navigation Shell

- **`src/components/AppSidebar.tsx`**: slim icon sidebar (`Planning`, `Modèles`, `Équipe`, `Stats`, `Paramètres`) with restaurant tooltip, `aria-current="page"`, and bottom theme toggle (`Sun` / `Moon`).
- **`src/components/PeriodToolbar.tsx`**: sticky single top toolbar (`z-40` so overflow menus always layer above sticky table headers):
  - Left: date range stepper (`< label >`), `Semaine XX` badge, week lock/publish indicator.
  - Center: `Jour | Semaine | Mois` segmented tabs.
  - Right: `Undo`, `Redo`, `Auto-planifier`, `Alertes` counter pill, overflow menu (`⋮`: `Combler Extras`, `Copier semaine précédente`, `Sauvegardes & Import/Export`, `Exporter JSON`, `Imprimer`, `Assistant de configuration`), and primary `Publier le planning` / `Publié · Brouillon` CTA.

## Planning Views & Modals

- **`src/components/PlanningByEmployeeView.tsx`** (`WEEK` / `EMPLOYEE`, modularized under `src/components/planning/`):
  - Corner `Employés | Postes` toggle with `Tout` / `Aucun` employee visibility filter controls and visible counter (`X/N affichés`).
  - Per-employee visibility switch (`role="switch"`) on every row to isolate one or more employees' schedules: hidden rows dim their identity, clear/compact their day cells, display `—` in `Total`, update department `visible/total` badges, and are excluded from print (`print:hidden`).
  - `Non assignés` row at the top displaying `understaffedSlots`; chips are clickable (`QuickAssignModal`) and draggable onto employees.
  - One cell per day per employee with stacked pastel shift cards (left role accent bar, start–end time, effective duration, `Sun`/`Moon` Midi/Soir icon, conflict `!` badge, hover `+` action on empty unlocked cells).
  - Blocked slots (absences and fixed rest days) render distinct badges, icons, and `.rp-rest-hatch` styling.
  - Department-tinted initials avatars (`SALLE` sky / `CUISINE` amber).
  - Per-day lock/unlock toggle (`Lock` / `LockOpen`) for strict read-only protection, distinct from the per-card and per-row **`Pin` / `PinOff`** controls (`Shift.isLocked`) which protect shifts against auto-scheduling and bulk overwrites while keeping them manually editable.
  - Sticky right `Total` column showing worked hours (`HHhMM`) and delta vs weekly contract (`+`/`-`/`OK`/`Extra`).
  - Sticky bottom `Heures travaillées` footer showing daily headcount, daily hours, and grand week total recalculated dynamically for currently visible employees.
- **`src/components/PlanningByRoleView.tsx`** (`WEEK` / `ROLE`): role-centric matrix with quick-assign buttons for understaffed slots and per-day locks.
- **`src/components/DayTimelineView.tsx`** (`DAY` / `EMPLOYEE`): hourly timeline (`08h → 04h`) synced with every item visible in a Week column — `Non assignés` vacant slots row (with clickable chips and missing hours), closed-day state, full-day and per-service absences and fixed rests (`getEmployeeSlotBlockReason`, `.rp-*-hatch`), editable `REST`/`CP`/`AM` shifts, proportionally positioned `WORKED` shift bars with conflict highlights/icons, `E` extra badges, `Pin`/`PinOff` shift pinning, per-day lock toggle, and hourly headcount footer with distinct present headcount.
- **`src/components/DayRoleTimelineView.tsx`** (`DAY` / `ROLE`): role-centric hourly timeline (`08h → 04h`) sharing `HOURS_AXIS`, `formatAxisHour`, and `getShiftBarGeometry` from `DayTimelineView.tsx`. Uses non-overlapping horizontal lane packing (`packIntoLanes`) for concurrent shifts and clickable missing-headcount bars (`QuickAssignModal`), with conflict/extra/pin indicators, closed-day state, per-role totals, and hourly headcount footer.
- **`src/components/MonthOverviewView.tsx`** (`MONTH`): monthly calendar overview jumping straight into any week.
- **`src/components/ShiftModal.tsx`**: create/edit shifts with status selection, per-shift meal break override (`breakMinutes`), and reusable **Shift Templates** (apply matching service template, save current shift as template, delete template).
- **`src/components/QuickAssignModal.tsx`**: smart candidate picker powered by `rankCandidatesForSlot()`, displaying contract deficits, weekly hours, skill match, and explicit block reasons.

## Templates & Seasons Views

- **`src/components/templates/TemplatesAndSeasonsView.tsx`**: two-tab workspace (`Atelier de modèles` / `Calendrier annuel`) hosting `TemplateStudioView` and `AnnualSeasonsCalendar`.
- **`src/components/templates/TemplateStudioView.tsx`** (modularized into `StudioToolbar`, `StudioPalette`, `StudioGrid`, and `TemplateShiftEditorModal`): drag-and-drop builder for reusable weekly templates supporting **multi-column day targeting**. Users can toggle individual day columns directly in `StudioGrid` headers (`aria-pressed`) or use quick presets (`Lun–Ven`, `Sam–Dim`, `Tous`, `Effacer`). Dragging a role or shift template from `StudioPalette` previews all matching target cells on the hovered service row and displays a `×N` badge on the drag overlay; the directly dropped slot is always included (and opened if closed), while other selected columns skip closed slots so days off are never reopened accidentally. Moving an existing grid shift stays single-cell.

## Team, Settings & Onboarding Views

- **`src/components/TeamView.tsx`** (modularized under `src/components/team/`): redesigned roster workspace defaulting to `table` view (with `table` / `cards` toggle), status filter (`ALL`, `CONTRACT`, `EXTRA`), category filter (`ALL`, `SALLE`, `CUISINE`, `MANAGERS` via `Role.isManager`), role filter, live search, and multi-field sorting (`name`, `role`, `sector`, `hours`, `delta`). Contract targets and deltas in `TeamTable`, `TeamCardsGrid`, and delta sorting scale to the active period via `analytics.weekFactor` (`getPeriodContractHours()` / `getContractDelta()`), with `tabular-nums` 3-column alignment in the `Planifié / Contrat` table column.
- **`src/components/EmployeeDetailDrawer.tsx`** (modularized under `src/components/employee-drawer/`): 3-tab drawer (`overview`, `profile`, `absences`) supporting employee creation/editing, ranked skills, absence management, shift-book sharing/printing, and the collapsible **`EmployeeFixedScheduleSection`** inside `overview` (just below `EmployeeScheduleView`), which uses a single unified weekly grid (`Lun–Dim × Midi/Soir`) with clickable day column headers to toggle full-day `REST` in one click, reuses centralized `getRoleCardTintStyle()` / `STATUS_META.REST.badge` styling, and filters the role selector strictly to the employee's assigned `skills`.
- **`src/components/SettingsView.tsx`** (modularized under `src/components/settings/`): live-saved establishment settings, operation mode, configurable HCR vigilance rules (daily rest, daily amplitude, meal break deduction, weekly/consecutive rest), role management (including `isManager`), and per-half-day opening/headcount matrix.
- **`src/components/OnboardingWizard.tsx`** (modularized under `src/components/onboarding/`): 3-step initial setup (restaurant & HCR rules, default/custom roles, optional first employees) plus JSON backup import or demo dataset loader.

## Design Tokens, Recipes & Theming

- **`src/styles/tokens.css`**: centralized semantic CSS custom properties (`--rp-*` for surfaces, borders, typography, brand accent, semantic feedback `success`/`warning`/`danger`/`info`, service icon colors `service-midi`/`service-soir`, print tokens `--rp-print-*`, and status/hatch patterns `rest`/`cp`/`am`/`re`) across `:root` (light), `.dark`, and `@media print`, bridged to Tailwind CSS v4 via `@theme inline` (`bg-app`, `bg-surface`, `bg-subtle`, `bg-muted`, `bg-hover`, `border-border`, `border-border-strong`, `text-fg`, `text-fg-secondary`, `text-fg-muted`, `accent`, `success*`, `warning*`, `danger*`, `info*`, `service-midi`, `service-soir`, `bg-today`, etc.).
- **`src/utils/colors.ts`** & **`src/styles/palette.ts`**: `src/utils/colors.ts` holds the pure unified hex color palette (`FALLBACK_ROLE_COLOR`, `DEFAULT_TEMPLATE_COLOR`, `ROLE_COLOR_PALETTE` = `TEMPLATE_COLOR_PALETTE` with `#0EA5E9`) shared across `styles`, `data`, and `domain`; `src/styles/palette.ts` re-exports those tokens alongside `getRoleCardTintStyle()` for dynamic role cards and hex-alpha tints.
- **`src/index.css`**: imports Tailwind v4 and `tokens.css`, enables `@custom-variant dark (&:where(.dark, .dark *));`, styles thin scrollbars, and provides reusable `@layer components` recipes (`.rp-card`, `.rp-card-subtle`, `.rp-modal-panel`, `.rp-grid-frame`, `.rp-input`, `.rp-input-sm`, `.rp-btn-primary`, `.rp-btn-secondary`, `.rp-btn-danger`, `.rp-badge-{accent,success,warning,danger,info,neutral}`, `.rp-alert-{success,warning,danger,info}`, `.rp-icon-box-{accent,success,warning,danger}`, `.rp-status-{rest,cp,am,re}`, `.rp-rest-hatch`, `.rp-cp-hatch`, `.rp-am-hatch`, `.rp-re-hatch`).
- **`src/components/ServiceIcon.tsx`**: shared `MIDI`/`SOIR` icon component (`Sun` / `Moon`) using semantic `text-service-midi` and `text-service-soir` tokens across planning and template studio views.
- **`src/hooks/useTheme.ts`**: persists `"light"` (default) or `"dark"` in `localStorage["restoplan_theme"]` and toggles the `.dark` class on `<html>`.

## Accessibility & Print

- All modals and drawers use `src/components/Modal.tsx` (`<dialog>`).
- Icon-only controls and per-employee visibility switches (`role="switch"`) carry descriptive `aria-label` attributes.
- Drag & drop supports both `PointerSensor` (6px activation distance) and `KeyboardSensor`.
- `@media print` forces light-mode tokens, hides `.no-print` chrome (sidebar, toolbar, lock icons, visibility switches) and filtered-out employee rows (`print:hidden`), and renders `.print-clean` tables.
