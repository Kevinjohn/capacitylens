# US-FIL-03 — Filter by client

As a company member, I want to filter allocations by client while keeping capacity cues truthful so that I can review client work without hiding total workload.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Filter by client** defaults to **All clients**, followed by Internal, then other clients by name. Choosing a client shows matching bars on matching rows and hides unmatched rows by default. Booked load on retained rows is calculated independently of this filter.
- **Show unallocated** reveals eligible unmatched resources as grayscale rows with any other work allowed by **Tentative**. **All clients** clears the client and project choices.

## User flow

```mermaid
flowchart TD
  N1["Choose a client"]
  N2["Matching rows show client work. Their booked load still includes other work"]
  B1["Show unallocated: eligible unmatched rows dim and show other non-hidden work"]
  N1 --> N2
  N1 -.-> B1
  N1 -.-> CLEAR["All clients resets the client and project choices"]
```

## Code flow

```mermaid
flowchart TD
  OPT["FilterSelect puts All clients before Internal and the other active clients by projected name"] --> SELECT["EntityFilters client FilterSelect → setToolbarFilters → setFilters"]
  SELECT --> ID{"applyFilterPatch receives a client id?"}
  ID -->|Concrete client| SET["Clear activity lens and retain project only if active and owned by that client"]
  ID -->|All clients| CLEAR["Clear client and project ids"]
  SET --> MATCH["allocVisible matches buildAllocationAttribution effective project and client"]
  CLEAR --> MATCH
  MATCH --> ACTIVE{"A client, project or activity lens is active?"}
  ACTIVE -->|No| ALL["Keep eligible rows and work allowed by Tentative"]
  ACTIVE -->|Yes| ROW{"createRowBuilder finds a renderable match in the model timeline?"}
  ROW -->|Yes| NORMAL["Keep matching row and bars"]
  ROW -->|No| KEEP{"buildSchedulerModel sees showUnmatched?"}
  KEEP -->|Yes| DIM["Keep grayscale row with other work allowed by Tentative"]
  KEEP -->|No| HIDE["Omit unmatched row"]
```

These controls use in-memory schedule filters for any role that can open Schedule, including Viewer and view-as-member. `buildAllocationAttribution` uses the effective project’s client when the project resolves. Projectless work with a known activity uses the scoped Internal client when available. See [How Schedule applies filters](US-FIL-01-search.md#how-schedule-applies-filters) for row visibility and capacity.

**Code references:** [toolbarFilterOptions.ts](../../../apps/frontend/src/components/scheduler/toolbarFilterOptions.ts#L16) · [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L148) · [setToolbarFilters](../../../apps/frontend/src/components/scheduler/useToolbarSearch.ts#L41) · [applyFilterPatch](../../../apps/frontend/src/store/filters.ts#L119) · [buildAllocationAttribution.ts](../../../apps/frontend/src/lib/buildAllocationAttribution.ts#L18) · [schedulerModelFilters.ts](../../../apps/frontend/src/components/scheduler/schedulerModelFilters.ts#L31) · [schedulerRowModel.ts](../../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L164) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L208) · [SchedulerToolbar.test.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.test.tsx#L307)
