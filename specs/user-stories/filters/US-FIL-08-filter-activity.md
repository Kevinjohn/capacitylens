# US-FIL-08 — Filter by activity (the activity lens)

As a company member, I want an activity lens across projects so that I can review internal or All projects work by activity.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Filter by activity** defaults to **All activities**, followed by an **Internal** group (**Internal — All**, then internal activities by name) and an **All projects** group (**All projects — All**, then all-projects activities by name). Each group appears only when it has active options. Use **Filter by project** to see work on project-specific activities.
- Choosing **Internal — All** or **All projects — All** shows matching bars of that kind; choosing one activity matches bars on that activity.
- Selecting a specific activity or kind resets **Filter by client** and **Filter by project** to All. Selecting a specific client or project resets **Filter by activity** to **All activities**. Choosing an All option clears its restriction and leaves the other filter family alone.
- **Show unallocated** works under the activity lens. The dropdown is absent when the company has no internal or all-projects activities and no activity lens is selected. A selection that loses its option shows a disabled **Unavailable activity** entry above **All activities** until another option is selected or the lens is reset. If a selected activity becomes project-specific, its option becomes unavailable but its bookings can still match the retained activity ID.

## User flow

```mermaid
flowchart TD
  N1["Choose an activity lens"]
  N2["Client and project clear. Matching activity bars remain across projects"]
  N3["Choose All activities to clear the activity restriction"]
  N1 --> N2
  N2 --> N3
  N2 -->|Choose a specific client or project| OTHER["Activity resets to All activities"]
  N2 -->|Current option becomes unavailable| MISSING["Unavailable activity appears. Bookings for the same activity can still show after a change to Project-specific"]
  MISSING --> CLEAR["Choose another option or All activities"]
```

## Code flow

```mermaid
flowchart TD
  OPT["buildFilterOptions supplies active Internal and All projects activities"] --> READY{"EntityFilters has an eligible activity or a retained selection?"}
  READY -->|No| HIDDEN["Omit Filter by activity"]
  READY -->|Yes| PICK{"ToolbarActivityFilter resolves current kind or id?"}
  PICK -->|Unavailable| DISABLED["Keep disabled Unavailable activity visible until selection changes"]
  PICK -->|Available or no selection| SELECT["Choose kind, activity id or All activities"]
  DISABLED --> SELECT
  DISABLED --> RETAIN["A retained activity ID still matches allocation.activityId even after the activity changes to Project-specific"]
  RETAIN --> ROWS
  SELECT --> PATCH["buildActivityFilterPatch → setToolbarFilters → setFilters"]
  PATCH --> LENS{"applyFilterPatch receives a concrete kind or id?"}
  LENS -->|Yes| MATCH["Clear client and project and match selected kind or id in allocVisible"]
  LENS -->|No| CLEAR["Clear activity lens and keep any current client or project lens"]
  MATCH --> ROWS["createRowBuilder and buildSchedulerModel retain matches and apply Show unallocated"]
  CLEAR --> ROWS
```

These controls use in-memory schedule filters for any role that can open Schedule, including Viewer and view-as-member. The picker omits project-specific activities. A deleted or archived activity has no renderable bars. A retained individual selection still matches by ID, even when the activity becomes project-specific and drops out of the picker. A retained kind still runs the kind predicate. Selecting a concrete client or project clears either activity selection. See [How Schedule applies filters](US-FIL-01-search.md#how-schedule-applies-filters) for row visibility and capacity.

**Code references:** [toolbarFilterOptions.ts](../../../apps/frontend/src/components/scheduler/toolbarFilterOptions.ts#L16) · [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L148) · [ToolbarActivityFilter.tsx](../../../apps/frontend/src/components/scheduler/ToolbarActivityFilter.tsx#L25) · [ToolbarActivityFilter.tsx](../../../apps/frontend/src/components/scheduler/ToolbarActivityFilter.tsx#L49) · [setToolbarFilters](../../../apps/frontend/src/components/scheduler/useToolbarSearch.ts#L41) · [applyFilterPatch](../../../apps/frontend/src/store/filters.ts#L119) · [schedulerModelFilters.ts](../../../apps/frontend/src/components/scheduler/schedulerModelFilters.ts#L31) · [schedulerRowModel.ts](../../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L166) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L208) · [ToolbarActivityFilter.test.tsx](../../../apps/frontend/src/components/scheduler/ToolbarActivityFilter.test.tsx#L91)
