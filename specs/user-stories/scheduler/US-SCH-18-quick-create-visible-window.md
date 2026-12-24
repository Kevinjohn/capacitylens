# US-SCH-18 — Quick-create defaults to the date you're looking at

As an Editor, I want quick-create to use the date at the left edge of the visible Schedule so that the default matches the period I am viewing.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- The row **+** seeds the date at the left edge of the visible timeline. Hours and external work start with equal **Start** and **End**. Time off starts with equal literal **Start** and **End** and a preselected, changeable resource. Tracked Days and Blocks show **Start**, a counted **Days over** and an **Ends {date}** hint. Days also shows **Days of work**. Work quick-create can seed a date that the allocation form refuses on Save.

## User flow

```mermaid
flowchart TD
  A["Editor pans to another date range"] --> B["Select + on an eligible resource row"]
  B --> Mode{"Current mode?"}
  Mode -->|Work| Work["One date seeds the new allocation at the visible left edge"]
  Mode -->|Time off| Off["The time-off form starts and ends on the visible left edge"]
```
