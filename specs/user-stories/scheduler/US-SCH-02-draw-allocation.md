# US-SCH-02 — Draw a new allocation across empty lane space

As an Editor, I want to draw a date range on an empty resource lane so that I can start an allocation with its resource and dates filled in.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- In Work mode, clicking or drawing from an eligible empty resource lane can open a prefilled allocation form.
- The form uses that resource. Hours and external-party forms retain the literal **Start** and **End**. For tracked resources in Days or Blocks, **Days over** counts working days in the drawn span and the form computes the end. That can shorten a span drawn through a trailing non-working day.

- A blocked pointer-down day, a pointer-down date that becomes blocked before release or an ineligible sorted start can leave no form.
- Escape, pointer cancellation, or changing the materialized timeline dates, column geometry or lane resource cancels the draw and clears its preview.

## User flow

```mermaid
flowchart TD
  A["Editor clicks or draws on a resource lane in Work mode"] --> B{"Can the selected gesture open the form?"}
  B -->|blocked or cancelled| None["No form opens"]
  B -->|eligible| Form["Open New allocation for that resource. Hours and external work show the drawn dates. Tracked Days and Blocks calculate the end from the working-day count"]
```

## Code flow

```mermaid
flowchart TD
  Grid["SchedulerGridRow supplies onDraw for planning writers"] --> Down["beginGesture checks the left pointer button, draw callback and creationBlocked"]
  Down -->|blocked or no callback| None["No drawing or form"]
  Down --> Preview["GestureLayers shows selected span"]
  Preview -->|Escape, pointer cancel or lane layout changes| None
  Preview --> Up["finishGesture rechecks pointer-down day and returns click date or sorted inclusive span"]
  Up -->|blocked| None
  Up --> Open["openDrawDialog checks the proposed first Work date"]
  Open -->|blocked or missing resource| None
  Open -->|allowed| Dialog["SchedulerDialog seeds AllocationDialog with sorted dates"]
  Dialog -->|Hours or external| LITERAL["Keep literal Start and End"]
  Dialog -->|Tracked Days or Blocks| COUNT["buildAllocationDialogSeed counts working days. Form computes End from Days over"]
```

This flow ends at the seeded `AllocationDialog`. [US-ALL-01](../allocation/US-ALL-01-create.md) traces Save, field and server refusal, and dismissal.

**Code references:**

- [SchedulerGridRow.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L174)
- [SchedulerGridRow.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L210)
- [useResourceLaneInteraction.ts](../../../apps/frontend/src/components/scheduler/useResourceLaneInteraction.ts#L60)
- [useResourceLaneInteraction.ts](../../../apps/frontend/src/components/scheduler/useResourceLaneInteraction.ts#L79)
- [ResourceLane.tsx](../../../apps/frontend/src/components/scheduler/ResourceLane.tsx#L138)
- [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L116)
- [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L39)
- [ResourceLane.test.tsx](../../../apps/frontend/src/components/scheduler/ResourceLane.test.tsx#L219)
