# How auto-scheduling generates a week

This guide explains what happens when a manager selects **Auto-planifier la semaine**, from the inputs to the resulting shifts. The scheduler uses a deterministic set of priorities and constraints to build and rebalance a plan. It does not guarantee a globally optimal or fully staffed week.

## Before generating

1. Configure opening days and services, roles, and the hours and rules in Settings.
2. Add active employees with contract or extra status, role skills and priorities, and daily and weekly hour limits. Set contract hours for contracted staff.
3. Record absences and recurring fixed schedules where applicable.
4. Assign the appropriate week template to the target week. If none is assigned, the default template is used. A published week uses its frozen template.
5. Review the week and pin shifts that should survive regeneration. Published weeks and weeks containing locked days must be made editable before auto-scheduling.

The week template supplies the required number of worked shifts by day, service and role. Template shifts can also supply individual start, end and break times. Otherwise the service configuration supplies the times.

## Generation at a glance

```mermaid
flowchart TD
    A["Week template, team and settings"] --> B["Confirm replacement if needed, then save snapshot"]
    B --> C["Keep pinned and non-worked shifts"]
    C --> D["Insert opted-in fixed schedules"]
    D --> E["Prepare rest windows and staffing requirements"]
    E --> F["Assign contracted employees"]
    F --> G["Rebalance eligible unpinned shifts"]
    G --> H["Fill remaining positions with extras"]
    H --> I["Review coverage and alerts"]
    I --> J["Manager publishes the week"]
```

The manager reviews and publishes the result separately. Generation can leave positions unfilled.

## Generation, step by step

1. **Save a recovery point.** The UI creates a local snapshot before running the scheduler. If the snapshot fails, the operation stops. When the week already contains shifts, the UI asks for confirmation before replacing them.
2. **Preserve existing data.** The engine keeps other weeks, non-worked entries such as rest and absence statuses, and pinned shifts in the target week. Unpinned worked shifts in the target week are eligible for replacement.
3. **Apply opted-in fixed schedules.** For active employees with automatic fixed scheduling enabled, the engine inserts recurring entries into free slots and pins them. Existing entries are retained. Missing roles, closed services and declared absences can cause entries to be skipped. Fixed entries do not pass through every normal candidate constraint, so review them after generation.
4. **Prepare rest and demand.** When consecutive rest is enabled, the engine reserves rest windows for contracted employees. It builds requirements for open services and roles with positive headcount, then processes roles with fewer qualified contracted employees first. Role order and chronological order break ties.
5. **Assign contracted employees.** The engine first fills within contract targets and reserved rest windows. Further passes can use alternative valid rest windows. A top-up pass can cross the contract target when doing so brings the employee closer to that target and remains within the weekly maximum.
6. **Rebalance.** The engine may transfer unpinned worked shifts between contracted employees when the receiving employee is closer to their target and the donor remains within the rebalancing criteria. Transfers must pass the candidate checks.
7. **Fill remaining demand with extras.** Eligible extras are considered for remaining vacancies, subject to their hour limits and applicable base checks. Unfilled requirements remain visible as understaffed slots.

## How candidates are selected

For ordinary assignments, the engine checks whether the employee is already booked for the service, is absent or on fixed rest, has the required skill, and can stay within daily hours. Configured daily rest and amplitude checks also apply. Contracted staff additionally pass weekly rest checks and the contract/weekly hour rules for the current pass. Extras are checked against their weekly maximum.

Contracted candidates are ranked primarily by the fraction of contract hours already assigned, with a penalty for lower-priority skills. Extras are ranked primarily by skill priority, then by hours already assigned. Hours are net of applicable breaks. The ranking is recalculated as shifts are assigned.

These are scheduling heuristics. The engine can leave a slot open even if a different combination of earlier choices could have filled it. Existing pinned and automatically injected fixed shifts may also contain conflicts, so review the resulting alerts and coverage before publishing.

### Ordinary candidate checks

```mermaid
flowchart TD
    A["Candidate for a vacant position"] --> B{"Free for this service and qualified?"}
    B -- No --> X["Try another candidate"]
    B -- Yes --> C{"No absence or fixed rest?"}
    C -- No --> X
    C -- Yes --> D{"Within daily hours and configured daily rest / amplitude rules?"}
    D -- No --> X
    D -- Yes --> E{"Pass weekly rules for this pass?"}
    E -- No --> X
    E -- Yes --> F["Eligible for ranking"]
    F --> G["Assign highest-ranked eligible candidate"]
    X --> H{"Any candidates left?"}
    H -- Yes --> A
    H -- No --> I["Leave position unfilled"]
```

This simplified view describes ordinary assignments. Pinned shifts and injected fixed schedules follow the preservation and insertion rules above.

## Example

Suppose Saturday lunch needs two servers and one cook. One server is already pinned. Alice has the server skill and is at 24 of 35 contract hours. Bob has the same skill and is at 32 of 35 hours. An extra is available.

If the shift duration and constraints permit it, Alice is a likely choice for the remaining server position because she is further below her contract target. The cook position is evaluated separately. If no contracted cook can take it, an eligible extra may be assigned. If nobody qualifies, the position remains unfilled for the manager to review.

```mermaid
flowchart LR
    subgraph Before["Saturday lunch · required positions"]
        A["Server 1 · pinned"]
        B["Server 2 · vacant"]
        C["Cook · vacant"]
    end
    subgraph After["Possible result after checks"]
        D["Server 1 · pinned employee"]
        E["Server 2 · Alice"]
        F["Cook · eligible extra or vacant"]
    end
    A --> D
    B --> E
    C --> F
```

Alice starts at 24/35 hours and Bob at 32/35. The example assumes Alice is eligible and the shift brings her closer to her target. The actual choice also depends on skill priority and the other requirements of the week.

## After generation

- Review understaffed services, hour totals, rest and amplitude alerts, and skipped fixed-schedule conflicts.
- Adjust individual shifts manually and pin those that should survive a later run.
- Use **Combler avec les Extras** to fill vacancies without regenerating the week. Use quick assignment to inspect ranked candidates for a specific vacancy.
- Publish the week when reviewed. The published template is frozen and normal planning edits are locked until the week returns to draft.
- Use undo or the pre-generation snapshot if the result needs to be reverted. Undo history is limited to the current session.

## Implementation references

- [`scheduler.ts`](../src/domain/scheduler.ts) — generation passes, ranking and rebalancing.
- [`scheduler/rules.ts`](../src/domain/scheduler/rules.ts) and [`scheduler/restBlocks.ts`](../src/domain/scheduler/restBlocks.ts) — candidate checks and rest windows.
- [`fixedSchedule.ts`](../src/domain/fixedSchedule.ts) — fixed-schedule preview and insertion.
- [`weekTemplates.ts`](../src/domain/weekTemplates.ts) — template selection and requirements.
- [`assignment.ts`](../src/domain/assignment.ts) — quick-assignment ranking, which is separate from the generation ranking.
- [`useAutoPlanAndTemplatesActions.ts`](../src/hooks/planning/useAutoPlanAndTemplatesActions.ts) — confirmation, snapshot and UI integration.
