# US-FIL-05 — Hide tentative allocations

As a company member, I want to hide tentative allocations so that I can present a confirmed plan while capacity still counts tentative work.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Tentative** starts on. Turning it off hides tentative bars; turning it on restores them.
- Capacity indicators use confirmed planning data, including tentative work hidden by this toggle. Turning the toggle back on restores bars eligible under the other filters.

## User flow

```mermaid
flowchart TD
  N1["Turn Tentative off"]
  N2["tentative bars hide; capacity still includes them"]
  N3["turn it on to restore bars"]
  N1 --> N2
  N2 --> N3
```

## Code flow

```mermaid
flowchart TD
  PILL["ViewFilters Tentative defaults to pressed"] --> STORE["setToolbarFilters → setFilters stores the inverse as hideTentative"]
  STORE --> MATCH["createWorkVisibility excludes tentative allocations while hideTentative is true"]
  MATCH --> LENS{"Work lens active with zero renderable matches in the model timeline?"}
  LENS -->|No| NORMAL["createRowBuilder uses the remaining matching bars"]
  LENS -->|Yes| SHOW{"showUnmatched enabled?"}
  SHOW -->|Yes| DIM["Retain grayscale row with other bars allowed by Tentative"]
  SHOW -->|No| HIDE["buildSchedulerModel omits row"]
  CAP["useSchedulerModelProjection reads buildPlanningCapacity from confirmed store rows"] --> STATS["applyVisibleUtilisation sets the visible-window utilisation from those figures"]
```

These controls use in-memory schedule filters for any role that can open Schedule, including Viewer and view-as-member. Pressing Tentative again restores bars eligible under the other filters. The toolbar commits any draft search with the toggle. See [How Schedule applies filters](US-FIL-01-search.md#how-schedule-applies-filters) for row visibility and capacity.

**Code references:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L189) · [setToolbarFilters](../../../apps/frontend/src/components/scheduler/useToolbarSearch.ts#L41) · [schedulerSlice.ts](../../../apps/frontend/src/store/slices/schedulerSlice.ts#L92) · [schedulerModelFilters.ts](../../../apps/frontend/src/components/scheduler/schedulerModelFilters.ts#L31) · [schedulerRowModel.ts](../../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L164) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L208) · [useSchedulerGridModel.ts](../../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L114) · [schedulerModel.filters.test.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.filters.test.ts#L86) · [schedulerModel.filters.test.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.filters.test.ts#L231)
