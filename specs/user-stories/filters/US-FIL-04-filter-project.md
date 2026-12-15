# US-FIL-04 — Filter by project

As a company member, I want to filter allocations by project so that I can focus on work for that project.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Filter by project** defaults to **All projects**, followed by active projects ordered by projected client name, then projected project name. Each option includes the client when available, as **Client / Project**. Choosing a project shows its matching bars on matching rows. Eligible resources with no matching work are hidden unless **Show unallocated** is checked, in which case they dim and can show other work allowed by **Tentative**.
- With a client selected, the choices are that client’s projects (a still-active project that moved to another client remains listed if already selected). Choosing a different client clears a project that does not belong to it; **All projects** removes just the project restriction. **Clear filters** resets every committed filter.

## User flow

```mermaid
flowchart TD
  N1["Choose a project"]
  N2["matching rows show project work; unmatched rows hide or dim"]
  B1["Client selected: project choices follow that client"]
  B2["Clear filters resets the schedule filters. Company visibility settings still apply"]
  N1 --> N2
  N1 -.-> B1
  N1 -.-> B2
  N1 -.-> A["All projects clears the project choice; other restrictions can remain"]
```

## Code flow

```mermaid
flowchart TD
  OPT["FilterSelect starts with All projects. buildFilterOptions scopes and sorts active projects by client then project, retaining a moved selected project"] --> SELECT["EntityFilters project FilterSelect → setToolbarFilters → setFilters"]
  SELECT --> ID{"applyFilterPatch receives project id?"}
  ID -->|Concrete project| SET["Clear activity lens and keep selected client"]
  ID -->|All projects| CLEAR["Clear project id and keep any current client or activity lens"]
  SET --> MATCH["allocVisible matches effective project via buildAllocationAttribution"]
  CLEAR --> MATCH
  MATCH --> LENS{"Any work lens remains active?"}
  LENS -->|No| FULL["Keep eligible rows with work allowed by Tentative"]
  LENS -->|Yes| ROW{"createRowBuilder finds a renderable match in the model timeline?"}
  ROW -->|Yes| NORMAL["Keep matching row and bars"]
  ROW -->|No| KEEP{"buildSchedulerModel sees showUnmatched?"}
  KEEP -->|Yes| DIM["Keep grayscale row with other work allowed by Tentative"]
  KEEP -->|No| HIDE["Omit unmatched row"]
```

These controls use in-memory schedule filters for any role that can open Schedule, including Viewer and view-as-member. Effective project attribution includes All projects work assigned to that project. If the moved project remains selected alongside the old client, the predicates still require both ids. Changing the client clears an incompatible project and choosing All clients clears any project. Labels use role-projected names, with ordering based on server `displayName` when present. See [How Schedule applies filters](US-FIL-01-search.md#how-schedule-applies-filters) for row visibility and capacity.

**Code references:** [toolbarFilterOptions.ts](../../../apps/frontend/src/components/scheduler/toolbarFilterOptions.ts#L16) · [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L148) · [setToolbarFilters](../../../apps/frontend/src/components/scheduler/useToolbarSearch.ts#L41) · [applyFilterPatch](../../../apps/frontend/src/store/filters.ts#L119) · [buildAllocationAttribution.ts](../../../apps/frontend/src/lib/buildAllocationAttribution.ts#L18) · [schedulerModelFilters.ts](../../../apps/frontend/src/components/scheduler/schedulerModelFilters.ts#L31) · [schedulerRowModel.ts](../../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L164) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L208) · [SchedulerToolbar.test.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.test.tsx#L373)
