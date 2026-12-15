# US-SCH-17 — Quick-create an allocation from a row's "+" button

As an Editor, I want to start an allocation from a resource row so that the correct resource is already selected.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- In Work draw mode, the row **+** (**Add allocation for {name}**) opens **New allocation for {name}** with that resource fixed and the visible left-edge date as a one-day seed. Hours and external work show **Start** and **End**. Tracked Days and Blocks show **Start**, a counted **Days over** and an **Ends {date}** hint. Days also shows **Days of work**.
- In Time off draw mode the same control is **Add time off for {name}** and opens the time-off form with a preselected, changeable resource and equal literal start/end dates; external resources have no **+** in Time off mode.
- The control appears only for Editors, Admins and Owners.

## User flow

```mermaid
flowchart TD
  A["Editor selects + on an eligible resource row"] --> Mode{"Current mode?"}
  Mode -->|Work| Work["Open New allocation with one date seeded at the visible start"]
  Mode -->|Time off on a person or placeholder| Off["Open Add time off with changeable resource and literal one-day range"]
```

## Code flow

```mermaid
flowchart TD
  Row["ResourceActions computes visibility from canEdit, drawMode and resource"] -->|viewer or external in Time off mode| None["No quick-create control"]
  Row -->|eligible, click +| Date["visibleStartDate supplies both seed dates"]
  Date -->|Work seeds without lane draw checks| Work["setDialog → SchedulerDialog opens AllocationDialog"]
  Date -->|Time off| Off["setDialog → SchedulerDialog opens TimeOffForm"]
```

This flow ends at the seeded form. [US-ALL-01](../allocation/US-ALL-01-create.md) and [US-TOF-01](../time-off/US-TOF-01-book-time-off.md) trace Save, cancellation and request outcomes.

**Code references:**

- [SchedulerGridRow.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L95)
- [useSchedulerViewport.ts](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts#L267)
- [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L39)
- [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L116)
