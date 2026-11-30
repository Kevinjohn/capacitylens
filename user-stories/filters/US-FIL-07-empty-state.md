# US-FIL-07 — Empty state when no resource matches

As a company member, I want a clear empty state when filters match no resources so that I know the schedule is filtered rather than missing data.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) with no eligible resource rows

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- When filters leave no resource rows, the Schedule shows **No resources match the current filters.** with a **Clear filters** action.
- Clearing the filters restores any eligible rows. If there are still none, **No resources yet** offers **Go to Resources**.

## User flow

```mermaid
flowchart TD
  N1["Apply filters with no matching resources"]
  N2["empty state explains the view"]
  B1["Select Clear filters"]
  N1 --> N2
  N2 --> B1
  B1 -->|Eligible rows| ROWS["Schedule rows appear"]
  B1 -->|Still empty| EMPTY["No resources yet offers Go to Resources"]
```

## Code flow

```mermaid
flowchart TD
  GRID["useSchedulerGridModel returns model and hasActiveFilters result"] --> EMPTY{"SchedulerGridContents sees an empty model?"}
  EMPTY -->|No| ROWS["Render scheduler rows"]
  EMPTY -->|Yes| ACTIVE{"SchedulerEmptyRow sees active filters?"}
  ACTIVE -->|Yes| CLEAR["No resources match the current filters → Clear filters"]
  CLEAR --> STORE["SchedulerGrid calls clearFilters directly → buildEmptyFilters"]
  STORE --> GRID
  ACTIVE -->|No| RESOURCES["No resources yet → Go to Resources"]
  RESOURCES --> NAV["navigateToResources"]
```

These controls use in-memory schedule filters for any role that can open Schedule, including Viewer and view-as-member. Recomputing after Clear filters produces eligible rows or the unfiltered empty state. The grid’s store action replaces the filter object, so the toolbar reconciles its draft and cancels its pending debounce. See [How Schedule applies filters](US-FIL-01-search.md#how-schedule-applies-filters) for row visibility and capacity.

**Code references:** [useSchedulerGridModel.ts](../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L223) · [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L208) · [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L68) · [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L378) · [schedulerSlice.ts](../../apps/frontend/src/store/slices/schedulerSlice.ts#L138) · [useToolbarSearch.ts](../../apps/frontend/src/components/scheduler/useToolbarSearch.ts#L25) · [SchedulerGrid.test.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.test.tsx#L457)
