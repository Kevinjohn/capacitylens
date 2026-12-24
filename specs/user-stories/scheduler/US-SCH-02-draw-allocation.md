# US-SCH-02 — Draw a new allocation across empty lane space

As an Editor, I want to draw a date range on an empty resource lane so that I can start an allocation with its resource and dates filled in.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- In Work mode, clicking or drawing from an eligible empty resource lane can open a prefilled allocation form.
- The form uses that resource. Hours and external-party forms retain the literal **Start** and **End**. For tracked resources in Days or Blocks, **Days over** counts working days in the drawn span and the form computes the end. That can shorten a span drawn through a trailing non-working day.

- A blocked pointer-down day, a pointer-down date that becomes blocked before release or an ineligible sorted start can leave no form.
- Escape, pointer cancellation, or changing the materialized timeline dates, column geometry or lane resource cancels the draw and clears its preview.

## User flow

```mermaid
flowchart TD
  A["Editor clicks or draws on a resource lane in Work mode"] --> B{"Can the selected gesture open the form?"}
  B -->|blocked or cancelled| None["No form opens"]
  B -->|eligible| Form["Open New allocation for that resource. Hours and external work show the drawn dates. Tracked Days and Blocks calculate the end from the working-day count"]
```
