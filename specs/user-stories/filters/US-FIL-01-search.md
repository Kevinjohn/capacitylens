# US-FIL-01 — Search resources by name or job title

As a company member, I want to search resources by name or job title so that I can find the people I want to review.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Search people…** matches resource display name, stored name or job title, using substring matching that ignores case and accents. Leading and trailing whitespace is ignored. An unnamed placeholder can match its displayed name. The input limits search to 256 UTF-16 code units and refuses an overlong paste with **This is too long.**
- Deleting the query removes search while keeping the other filters. An accepted edit or paste clears the overlong-paste error. **Clear filters** resets the query and other filters; a displayed paste error can remain until another accepted input or the filter row closes.

## User flow

```mermaid
flowchart TD
  N1["Open Show filters and enter a name or job title in Search people"]
  N2["Matching resources remain after the search settles"]
  B1["No matches: see the empty state and clear filters"]
  B2["Clear the query: matching rows return"]
  N1 --> N2
  N1 -->|Overlong paste| ERROR["Paste is refused and the input shows an error"]
  N1 -.-> B1
  N1 -.-> B2
```

## Code flow

```mermaid
flowchart TD
  OPEN["SchedulerToolbar owns useToolbarSearch and Show filters mounts SchedulerToolbarFilters"] --> INPUT{"Search people input event"}
  INPUT -->|Paste would exceed 256 UTF-16 units| ERROR["rejectOverlongQueryPaste prevents paste and FieldError appears"]
  INPUT -->|Change accepted, including clear| DRAFT["SchedulerToolbarFilters clears its field error. useToolbarSearch.changeSearch updates the draft and starts a 180 ms timer"]
  DRAFT --> TIMER{"Pending search outcome"}
  TIMER -->|Timer fires before cancellation| COMMIT["setFilters commits search"]
  TIMER -->|Another toolbar filter changes| BOTH["setToolbarFilters cancels timer and commits patch with draft search"]
  TIMER -->|Clear filters, external filter replacement or company change| CANCEL["Cancel pending search and reset draft from current filters"]
  COMMIT --> MATCH["createAllocationFilters.resourceVisible folds and matches display name, stored name and job title"]
  BOTH --> MATCH
  MATCH --> ROWS["buildSchedulerModel retains matching eligible rows and drops empty groups"]
  ERROR -->|Clear filters| RESET["Reset query and filters. Keep the local field error until accepted input or unmount"]
```

Closing the filter row leaves the toolbar and its pending timer mounted.

### How Schedule applies filters

The in-memory filters apply to Schedule for every reader, including Viewer and View as member. Search starts blank in a fresh company scope. Whitespace at the ends of the committed query is ignored.

- [`createAllocationFilters`](../../../apps/frontend/src/components/scheduler/schedulerModelFilters.ts#L66) checks enabled resource kinds, search and a still-valid discipline. Its allocation predicate checks the client/project or activity lens plus **Tentative**.
- [`createRowBuilder`](../../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L155) matches bars across the materialised timeline. A row with a matching bar shows matching work. If a lens has no matching bar on a row, [`buildSchedulerModel`](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L206) hides it unless **Show unallocated** is enabled. Retained rows appear in grayscale and can show other in-timeline bars allowed by **Tentative**.
- [`buildPlanningCapacity`](../../../apps/frontend/src/store/planningCapacity.ts#L24) calculates capacity from confirmed planning rows and the company date, including hidden tentative work. [`useSchedulerModelProjection`](../../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L102) overlays pending allocation displays separately and uses `applyVisibleUtilisation` to calculate utilisation for the visible window. The retained rows use confirmed load independent of the filter. The Schedule summary averages only tracked rows in the projected groups, including collapsed rows. Dates with zero availability are excluded from the utilisation ratio.

**Code references:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L239) · [localQueryInput.ts](../../../apps/frontend/src/lib/localQueryInput.ts#L5) · [useToolbarSearch.ts](../../../apps/frontend/src/components/scheduler/useToolbarSearch.ts#L36) · [schedulerModelFilters.ts](../../../apps/frontend/src/components/scheduler/schedulerModelFilters.ts#L26) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L208) · [SchedulerToolbar.test.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.test.tsx#L608)
