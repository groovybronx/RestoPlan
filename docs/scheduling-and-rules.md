# Planning, rules and alerts

This guide explains how RestoPlan builds a restaurant schedule, what the rules mean and what to check before publishing. The interface uses French labels. The examples below use a restaurant with lunch and dinner services.

For a walkthrough of the generation algorithm, see [How auto-scheduling generates a week](./auto-scheduling.md). For instructions in French, see the [user guide](./GUIDE_UTILISATEUR.md).

## 1. Start with the restaurant's needs

A **week template** describes how many people are needed for each role and service. It can also specify their start and end times. Assign a template to a week in **Modèles**, or use the default template.

For example, Saturday lunch might need two servers and one cook:

| Service | Role | People needed |
| --- | --- | --- |
| Saturday lunch | Server | 2 |
| Saturday lunch | Cook | 1 |

If only one server and one cook are scheduled, the lunch service is missing one server. RestoPlan displays the unfilled position so the manager can review it.

The restaurant's operation mode determines the services shown:

- **Coupure** uses lunch (`MIDI`) and dinner (`SOIR`) slots.
- **Continu** uses one continuous service, represented by the lunch slot.
- **Mixte** supports lunch and dinner configurations according to the day.

Opening hours and closed services are configured in **Paramètres** and can be reflected in the week template.

## 2. Understand the team information

Each employee can have several roles, with a priority for each role. A server who is also trained for the bar can be considered for either role. Contracted staff have weekly contract hours; extras can be used to cover remaining needs.

The schedule also takes account of:

- **Absences** — dates when the employee is unavailable, including the first and last day entered.
- **Fixed schedules** — recurring work or rest entries for a day and service. A fixed rest entry on Saturday lunch does not automatically block Saturday dinner.
- **Hour limits** — the employee's maximum daily and weekly hours.
- **Pinned shifts** — individual entries the manager wants to keep during regeneration.

A fixed schedule can be set to apply automatically. Compatible entries are inserted and pinned when generation runs. Existing entries are kept, and conflicts such as an absence or a closed service can cause an entry to be skipped.

## 3. What the working-time rules mean

The rules in **Paramètres** are configurable. Check that the values match the applicable rules for your establishment. RestoPlan's checks assist the manager and do not establish legal compliance on their own.

### Daily rest

Daily rest is the time between the end of one working day and the start of the next. RestoPlan checks the evening-to-next-lunch transition when this rule is enabled.

For example, if dinner ends at 23:30 and lunch starts at 11:00 the next day, the rest interval is 11 hours 30 minutes. With an 11-hour setting, this example meets the configured threshold.

```mermaid
flowchart LR
    A["Monday · finish 23:30"] --> B["Rest · 11 h 30 min"] --> C["Tuesday · start 11:00"]
```

### Daily amplitude

Amplitude is the span from the first start to the last finish on a day. It includes the gap between split services.

For example, working 11:00–15:00 and 18:00–23:00 gives 9 hours of work before meal deductions, spread across a 12-hour amplitude. A maximum amplitude of 11 hours would trigger a warning or prevent an ordinary automatic assignment.

```mermaid
flowchart LR
    A["11:00–15:00 · work 4 h"] --> B["15:00–18:00 · gap 3 h"] --> C["18:00–23:00 · work 5 h"]
```

### Meal breaks and counted hours

When meal-break deduction is enabled, the default break is subtracted from the shift's duration. A shift can have its own break value.

For example, 11:00–15:00 is 4 hours elapsed. With a 30-minute deduction, it counts as 3 hours 30 minutes of work. The break does not shorten the shift's start-to-end span.

### Weekly rest and hour limits

The weekly rest setting applies to contracted employees in the automatic scheduling process. When consecutive rest is required, the engine looks for a continuous run of non-worked service slots. In split-service mode, each slot represents half a day for this calculation. Closed services and other non-worked slots can contribute to the rest count.

Weekly contract hours are a target. The weekly maximum is a separate limit. The engine may assign a shift that takes someone slightly above their contract target if it brings them closer to that target and stays within the maximum.

## 4. How automatic scheduling works

In the week view, select **Auto-planifier la semaine**. If the week already contains shifts, RestoPlan asks for confirmation. It creates a local snapshot before calculating. A published week or a week with locked days must be made editable first.

```mermaid
flowchart TD
    A["Read the week's needs and team"] --> B["Keep pinned and non-worked entries"]
    B --> C["Apply enabled fixed schedules"]
    C --> D["Assign eligible contracted staff"]
    D --> E["Rebalance eligible unpinned shifts"]
    E --> F["Fill remaining positions with eligible extras"]
    F --> G["Review vacancies and alerts"]
```

The engine checks skills, absences, fixed rest and hour limits for ordinary assignments. It also checks enabled daily rest and amplitude rules and the applicable weekly rules. Roles with fewer qualified contracted employees are considered early.

A result can still contain vacant positions. Fixed and pinned entries may require review because they do not all go through the ordinary candidate checks. The manager should review the result before publishing.

The quick-assignment window shows candidates ranked by availability, skills and hours remaining to complete their contract. Some blocked candidates can still be selected manually. Check the displayed reasons before saving an assignment.

## 5. Read the results and alerts

The planning views show who is scheduled by employee or role. The statistics and alerts help answer the following questions.

| What to check | What it means | What to do |
| --- | --- | --- |
| Unassigned position | A role still needs someone for a service. | Open the position and review candidates. |
| Daily or weekly hours | Planned hours may exceed a configured limit. | Review the employee's other shifts. |
| Rest or amplitude alert | The gap between shifts or the daily span may conflict with a setting. | Adjust the times or choose another employee. |
| Absence or fixed-rest conflict | A worked shift overlaps an unavailable period. | Review the shift and the employee's availability. |
| Contract hours | Planned hours differ from the employee's target. | Review the weekly distribution. |

**Combler avec les Extras** tries to fill vacancies without regenerating the entire week. It is useful after a manual adjustment.

## 6. Keep a reviewed week stable

A **pin** protects an entry from automatic regeneration, copying a previous week and applying a week template. The manager can still edit the entry manually.

A **locked day** or **published week** restricts normal planning edits. Publishing freezes the week's template for reference. Return the week to draft before editing it through the planning controls.

Before replacing a week, review the confirmation and the snapshot. If the result is unsuitable, use undo during the current session or restore the pre-generation snapshot.

## Technical references

For implementation details, see [the generation walkthrough](./auto-scheduling.md), [scheduler](../src/domain/scheduler.ts), [fixed schedules](../src/domain/fixedSchedule.ts), [candidate ranking](../src/domain/assignment.ts) and [analytics](../src/domain/analytics.ts). Automated checks run with `npm test` and `npm run test:e2e`.
