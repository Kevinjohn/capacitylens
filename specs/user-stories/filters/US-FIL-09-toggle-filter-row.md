# US-FIL-09 — Show or hide the schedule filters

As a company member, I want to show or hide the filter row so that I can keep the Schedule compact when filters are not needed.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Show filters** opens the filter row and changes to **Hide filters**; hiding it removes those controls from view and keeps the current filters. A search that was already pending can still take effect.
- When the row is hidden and a filter applies, the toolbar shows the first selection, a count of additional filters and **Clear filters**. Clearing restores unfiltered results without expanding the row.
- The expanded row contains **Search people…**, the discipline, client, project and activity filters that apply, **Tentative**, the Work / Time off draw mode for Editors and above, **Show unallocated** while a client, project or activity filter is set, and **Clear filters**.

## User flow

```mermaid
flowchart TD
  N1["Choose Show filters"]
  N2["filter row opens"]
  N3["choose Hide filters to close it; selections remain"]
  N1 --> N2
  N2 --> N3
  N3 -->|Active selection| SUMMARY["Review the selection and extra filter count"]
  SUMMARY -->|Clear filters| ALL["Return to unfiltered rows"]
```

## Code flow

```mermaid
flowchart TD
  CHROME["SchedulerToolbarChrome renders Show filters with aria-expanded"] --> TOGGLE["SchedulerToolbarChrome toggles the local filtersOpen state, initially closed"]
  TOGGLE --> OPEN{"SchedulerToolbar sees filtersOpen?"}
  OPEN -->|No| HIDE["Unmount SchedulerToolbarFilters and keep useToolbarSearch and its timer mounted"]
  HIDE -->|Active filters| SUMMARY["Show a compact summary and clear action"]
  OPEN -->|Yes| SHOW["Mount SchedulerToolbarFilters using existing ui.filters"]
  SHOW --> EDIT{"useCanEdit allows planning writes?"}
  EDIT -->|Yes| DRAW["ViewFilters includes Work / Time off draw mode"]
  EDIT -->|No| FILTERS["Filter controls remain available"]
```

These controls use in-memory schedule filters for any role that can open Schedule, including Viewer and view-as-member. The row toggle changes component state only. See [How Schedule applies filters](US-FIL-01-search.md#how-schedule-applies-filters) for row visibility and capacity. Discipline and activity controls depend on settings or active options and retained selections. Show unallocated requires a work lens.

**Code references:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L53) · [useToolbarSearch.ts](../../../apps/frontend/src/components/scheduler/useToolbarSearch.ts#L23) · [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx#L78) · [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L148) · [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L189) · [SchedulerToolbar.test.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.test.tsx#L161)
