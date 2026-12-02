# US-SCH-16 — Collapse and expand a discipline group

As an Editor, I want to collapse and expand discipline groups so that I can focus the Schedule on selected teams.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](../../docs-src/using/read-the-schedule.md#find-a-person-s-row)

**Source:** [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Selecting a group header collapses its resource rows and shows **{count} hidden**.
- Selecting it again expands the group. This affects the current Schedule view.

## User flow

```mermaid
flowchart TD
  A["Viewer selects a discipline heading"]
  B["Resource rows collapse and hidden count appears"]
  C["Viewer selects the heading again"]
  D["Resource rows return"]
  A --> B
  B --> C
  C --> D
```

## Code flow

```mermaid
flowchart TD
  Group["SchedulerGridGroupHeader renders toggle for each visible group"] --> Toggle["toggleGroup updates ui.collapsedGroups"]
  Toggle --> Flatten["useSchedulerGridVirtualization → flattenVisibleItems"]
  Flatten -->|collapsed| Omit["Omit group resource rows"]
  Flatten -->|expanded| Rows["Include group rows in virtual layout"]
  Toggle --> Summary["SchedulerGridGroupHeader updates expanded state and shows hidden count when collapsed"]
```

The authorized [planning read](../REFERENCE.md#planning-reads-and-writes) supplies the groups’ resources. The toggle updates in-memory Schedule state and sends no planning write. The same control works for discipline, fallback and external groups.

**Code references:**

- [SchedulerGridGroupHeader.tsx](../../apps/frontend/src/components/scheduler/SchedulerGridGroupHeader.tsx#L26)
- [schedulerSlice.ts](../../apps/frontend/src/store/slices/schedulerSlice.ts#L170)
- [useSchedulerGridVirtualization.ts](../../apps/frontend/src/components/scheduler/useSchedulerGridVirtualization.ts#L25)
