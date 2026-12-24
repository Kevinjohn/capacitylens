# US-SCH-09 — Over-allocated days are flagged with an over-marker

As an Editor, I want over-capacity days marked on the Schedule so that I can see when allocated hours exceed availability.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](../../docs/using/read-the-schedule.md#spot-overwork)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- With Hours or Days scheduling input, a resource day gets the over-capacity marker (red top border and red fill) only when its allocated hours exceed its available hours; the comparison allows for floating-point representation tolerance.
- With Blocks, allocations carry no hours, so a day is marked only when an allocation overlaps personal time off or a company closure.
- On a day with personal time off or a company closure, the marker uses a stronger red fill. External resources are not capacity-tracked and show no marker.

## User flow

```mermaid
flowchart TD
  A["Viewer inspects a resource day"] --> Kind{"Scheduling input and capacity tracking"}
  Kind -->|Hours or Days on a tracked row| Load{"Hours exceed availability?"}
  Kind -->|Blocks on a tracked row| Conflict{"Booking overlaps time off or closure?"}
  Kind -->|external| None["No capacity marker"]
  Load -->|no| None
  Conflict -->|no| None
  Load -->|yes| Absence{"Day has personal time off or a closure?"}
  Conflict -->|yes| Absence
  Absence -->|yes| Strong["Marker has a stronger red fill"]
  Absence -->|no| Ordinary["Show red marker"]
```
