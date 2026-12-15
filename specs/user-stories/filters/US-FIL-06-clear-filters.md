# US-FIL-06 — Clear all filters at once

As a company member, I want to clear all active filters at once so that I can return to the full schedule quickly.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Clear filters** is enabled only when nonblank committed search, a discipline, client, project or activity filter is set, or Tentative is turned off.
- **Clear filters** uses the same neutral outline style and sentence-case label while enabled or disabled; active filters do not change its colour or add a destructive icon.
- Selecting it resets search, every selection filter, **Tentative** (back on) and **Show unallocated** (back off). A displayed overlong-paste error may remain until another accepted search edit or paste, or until the filter row closes.

## User flow

```mermaid
flowchart TD
  N1["Choose Clear filters"]
  N2["search, selection filters, Tentative and Show unallocated reset"]
  N3["schedule recalculates with every filter reset"]
  N1 --> N2
  N2 --> N3
  N2 -->|Paste error already visible| ERROR["The message remains until accepted search input or closing the filter row"]
```

## Code flow

```mermaid
flowchart TD
  VIEW["ViewFilters renders Clear filters"] --> ACTIVE{"hasActiveFilters sees a committed restriction?"}
  ACTIVE -->|No| DISABLED["Button disabled"]
  ACTIVE -->|Yes, clicked| CLEAR["useToolbarSearch.clearSearch cancels timer and clears the draft"]
  CLEAR --> STORE["clearFilters replaces ui.filters with buildEmptyFilters"]
  STORE --> MODEL["buildSchedulerModel re-evaluates rows with the reset filters"]
```

These controls use in-memory schedule filters for any role that can open Schedule, including Viewer and view-as-member. `hasActiveFilters` checks a nonblank committed search, discipline, work lens or hidden tentative work. Show unallocated alone leaves the button disabled, and `buildEmptyFilters` also resets that flag. The grid’s separate empty-state action calls `clearFilters` directly.

**Code references:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L189) · [hasActiveFilters](../../../apps/frontend/src/store/filters.ts#L140) · [useToolbarSearch.ts](../../../apps/frontend/src/components/scheduler/useToolbarSearch.ts#L46) · [schedulerSlice.ts](../../../apps/frontend/src/store/slices/schedulerSlice.ts#L99) · [filters.ts](../../../apps/frontend/src/store/filters.ts#L23) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L208) · [SchedulerToolbar.test.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.test.tsx#L555)
