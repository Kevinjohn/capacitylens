# US-SCH-11 — Time off renders as a labelled hatched block

As an Editor, I want time off shown as a labelled block so that time off is distinct from scheduled work.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](../../docs/using/read-the-schedule.md#see-time-off-and-closures)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Company closures show a separate band where there is tracked grid height. Its visible label is horizontal above 44 px and vertical at or below that width. The closure name and dates are available as static screen-reader text.
- Each time-off entry appears as a hatched block across its dates on the resource lane, behind the allocation bars. The block shows its type (Holiday, Sick, Unpaid or Other) when it is wider than 44 px; the type is always available to screen readers.

## User flow

```mermaid
flowchart TD
  A["Viewer opens a resource lane with time off"] --> B{"Hatched block wider than 44 px?"}
  B -->|yes| Label["Read the visible time-off type"]
  B -->|no| Compact["See the hatch and hear the type with a screen reader"]
  A -->|company closure overlaps view| Closure["See the band where tracked rows have height. Read its name and dates with a screen reader"]
```

## Code flow

```mermaid
flowchart TD
  Read["Authorized active planning projection contains personal time off and closures"] --> Model["createRowBuilder intersects personal intervals with materialized timeline"]
  Model -->|outside range or external row| None["No personal block"]
  Model -->|tracked row and overlap| Render["ResourceLane → ScheduleSignals draws hatched block with spoken type"]
  Render -->|over 44 px| Label["Show visible type"]
  Render -->|at most 44 px| Compact["Spoken type only"]
  Read --> Closure["SchedulerGridRows → ClosureBand clips the visual band and chooses horizontal or vertical label"]
  Read --> Footer["SchedulerGridFooter provides closure name and dates as screen-reader-only text outside the live region"]
```

Allocation bars remain a distinct layer. The separate closure band covers tracked rows.

**Code references:**

- [schedulerRowModel.ts](../../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L44)
- [schedulerRowModel.ts](../../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L193)
- [ResourceLane.tsx](../../../apps/frontend/src/components/scheduler/ResourceLane.tsx#L103)
- [ResourceLane.tsx](../../../apps/frontend/src/components/scheduler/ResourceLane.tsx#L167)
- [SchedulerGridRows.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridRows.tsx#L100)
- [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L191)
- [SchedulerGrid.test.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.test.tsx#L238)
