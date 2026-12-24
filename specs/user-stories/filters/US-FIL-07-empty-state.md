# US-FIL-07 — Empty state when no resource matches

As a company member, I want a clear empty state when filters match no resources so that I know the schedule is filtered rather than missing data.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) with no eligible resource rows

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- When the projected Schedule is empty and a committed filter is active, the Schedule shows **No resources match the current filters.** with **Clear filters**. This can happen with an empty roster and a stale discipline choice that the model skips. Without an active filter, a projected empty roster shows **No resources yet**, including when company preferences hide all its resource types.
- Clearing the filters restores any eligible rows. If there are still none, **No resources yet** offers **Go to Resources**.

## User flow

```mermaid
flowchart TD
  N1{"Schedule has no rows. Are any filters active?"}
  N1 -->|Yes| B1["No resources match the current filters. Select Clear filters"]
  N1 -->|No| EMPTY["No resources yet offers Go to Resources"]
  B1 -->|Eligible rows| ROWS["Schedule rows appear"]
  B1 -->|Still empty| EMPTY
```
