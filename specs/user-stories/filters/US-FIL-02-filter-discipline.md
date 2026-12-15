# US-FIL-02 — Filter by discipline

As a company member, I want to filter resources by discipline so that I can focus on one team.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Filter by discipline** appears only when disciplines are enabled and at least one exists; it defaults to **All disciplines** and lists the disciplines in schedule order after it.
- Selecting a discipline shows only the resources in that discipline; **All disciplines** removes the discipline restriction. Other filters still apply.

## User flow

```mermaid
flowchart TD
  N1["Open filters"]
  N2["choose a discipline"]
  N3["only that resource group remains"]
  N4["choose All disciplines to remove the discipline restriction"]
  N1 --> N2
  N2 --> N3
  N3 --> N4
```

## Code flow

```mermaid
flowchart TD
  FILTERS["SchedulerToolbar uses buildFilterOptions on active scoped data"] --> READY{"Use disciplines enabled and discipline options exist?"}
  READY -->|No| HIDDEN["EntityFilters omits Filter by discipline"]
  READY -->|Yes| SELECT["FilterSelect shows disciplines in compareByDisciplineOrder order"]
  SELECT --> PATCH["setToolbarFilters → setFilters with selected disciplineId or null for All disciplines"]
  PATCH --> RESOLVE{"createAllocationFilters finds an active selected discipline with disciplines enabled?"}
  HIDDEN --> RESOLVE
  RESOLVE -->|Yes| MATCH["resourceVisible also requires the matching discipline"]
  RESOLVE -->|No| PASS["resourceVisible skips the discipline check"]
  MATCH --> MODEL["buildSchedulerModel retains eligible rows"]
  PASS --> MODEL
```

These controls use in-memory schedule filters for any role that can open Schedule, including Viewer and view-as-member. A deleted discipline id can remain in the filter store while the model skips it. The toolbar commits the current draft search with the selection. See [How Schedule applies filters](US-FIL-01-search.md#how-schedule-applies-filters) for row visibility and capacity.

**Code references:** [toolbarFilterOptions.ts](../../../apps/frontend/src/components/scheduler/toolbarFilterOptions.ts#L16) · [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L148) · [setToolbarFilters](../../../apps/frontend/src/components/scheduler/useToolbarSearch.ts#L41) · [schedulerSlice.ts](../../../apps/frontend/src/store/slices/schedulerSlice.ts#L92) · [schedulerModelFilters.ts](../../../apps/frontend/src/components/scheduler/schedulerModelFilters.ts#L81) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L208) · [SchedulerToolbar.test.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.test.tsx#L185)
