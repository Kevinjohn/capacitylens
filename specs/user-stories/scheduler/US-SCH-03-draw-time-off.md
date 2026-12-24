# US-SCH-03 — Draw time off directly on a lane

As an Editor, I want to draw a date range in Time off mode so that I can start a time-off entry for the resource on that lane.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- In Time off mode, clicking or drawing from an eligible date on a person or placeholder lane can open a prefilled time-off form. External rows cannot open this form.
- The lane’s work bars do not intercept the time-off draw.

- A blocked pointer-down day, a pointer-down date that becomes blocked before release or an ineligible sorted start can leave no form.
- Escape, pointer cancellation, or changing the materialized timeline dates, column geometry or lane resource cancels the draw and clears its preview.

## User flow

```mermaid
flowchart TD
  A["Editor clicks or draws on a resource lane in Time off mode"] --> B{"Can the selected gesture open the form?"}
  B -->|blocked or cancelled| None["No form opens"]
  B -->|eligible| Form["Open Add time off with that resource and the literal inclusive dates"]
```
