# US-SCH-18 — Quick-create defaults to the date you're looking at

As an Editor, I want quick-create to use the date at the left edge of the visible Schedule so that the default matches the period I am viewing.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- The row **+** seeds the date at the left edge of the visible timeline. Hours and external work start with equal **Start Date** and **End**. Time off starts with equal literal **Start** and **End** and a preselected, changeable resource. Tracked Days and Blocks show **Start Date**, a counted **Days over** and an **Ends {date}** hint. Days also shows **Days of work**. Work quick-create can seed a date that the allocation form refuses on Save.

## User flow

```mermaid
flowchart TD
  A["Editor pans to another date range"] --> B["Select + on an eligible resource row"]
  B --> Mode{"Current mode?"}
  Mode -->|Work| Work["One date seeds the new allocation at the visible left edge"]
  Mode -->|Time off| Off["The time-off form starts and ends on the visible left edge"]
```

## Code flow

```mermaid
flowchart TD
  Scroll["useVisibleStartDate exposes callback using live scrollLeft and geometry"] --> Click["ResourceActions calls visibleStartDate at eligible row + click"]
  Click --> Seed["setDialog supplies selected resource and same start/end date"]
  Seed -->|Time off, tracked row| Off["SchedulerDialog opens TimeOffForm with literal dates"]
  Seed -->|Work| Work["SchedulerDialog opens AllocationDialog"]
  Work -->|external or Hours| Dates["AllocationScheduleFields shows Start Date and End"]
  Work -->|tracked Days or Blocks| Counted["AllocationScheduleFields shows Start Date, Days over and the Ends date hint. Days also shows Days of work"]
```

`useVisibleStartDate` uses the geometry and live scroll position when the viewport element exists. With no viewport element it tries the first materialised date. If the selected lookup supplies no date, it uses `ui.originDate`. Time off + is absent for external rows. This flow ends at form initialization. [US-ALL-01](../allocation/US-ALL-01-create.md) and [US-TOF-01](../time-off/US-TOF-01-book-time-off.md) trace persistence and dismissal.

**Code references:**

- [useSchedulerViewport.ts](../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts#L255)
- [useSchedulerViewport.ts](../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts#L337)
- [SchedulerGridRow.tsx](../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L95)
- [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L39)
- [allocationDialogDraft.ts](../../apps/frontend/src/components/scheduler/allocationDialogDraft.ts#L299)
- [AllocationScheduleFields.tsx](../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx#L283)
- [useSchedulerViewport.test.tsx](../../apps/frontend/src/components/scheduler/useSchedulerViewport.test.tsx#L72)
