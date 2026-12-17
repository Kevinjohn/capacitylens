# US-ALL-06 — Change an allocation's assignee

As an Editor, I want to change an allocation’s assignee so that work can move to the resource who will do it.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`) → Work mode → work bar → Edit allocation → Assignee

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx)

## Acceptance criteria

| Field    | Control | Required/default/conditions                                                                                                                                                                                                                                                                                                                                                                  |
| -------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assignee | Select  | Required; prefilled with the current resource. Offers active resources of enabled kinds plus the current assignee even when their kind is hidden. Choosing a bound placeholder fixes Project and clears Activity. Other choices leave the current Project and Activity selected, subject to validation on Save. The other edit fields remain as described in [US-ALL-02](US-ALL-02-edit.md). |

## User flow

```mermaid
flowchart TD
  A["Open the allocation and choose another Assignee"] -->|Save| Check{"Draft current and start eligible?"}
  A -->|Cancel| Keep["Discard the unsent change"]
  Check -->|stale| Reopen["Reopen to edit current values"]
  Check -->|invalid| Field["Correct placement or assignment"]
  Check -->|eligible| Pending["Show proposed booking on the destination row while pending"]
  Pending -->|accepted| Saved["Booking moves to the destination"]
  Pending -->|refused| Error["Read the error and keep the draft"]
  Pending -->|unconfirmed| Unknown["Check whether the assignee changed"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```

## Code flow

```mermaid
flowchart TD
  Edit["AllocationTargetFields renders edit-only Assignee choices from useAllocationDialogState"] --> Change["changeAssignee updates the form draft"]
  Change -->|bound placeholder| Reset["Set bound project and clear Activity"]
  Reset --> Submit["createAllocationIntents checks opening basis, parses and preflights new assignment"]
  Change -->|other resource| Submit
  Edit -->|Cancel| Closed["Close form without sending draft"]
  Submit -->|stale or invalid| Field["Show form or field error"]
  Submit --> Update["updateAllocation → buildAllocationUpdate"]
  Update -->|unchanged| Closed
  Update -->|changed| Send["updateAllocation attaches the form's openedUpdatedAt to allocation.update"]
  Send --> Pending["applyPendingVisualOverlay draws the proposed assignee and dates"]
  Send --> Commit["The planning transaction checks live write access; allocation.update checks the opening row timestamp"]
  Commit --> Write["writeEntity checks assignment; changed resource enforces availability and applicable working day"]
  Write -->|accepted receipt| Saved["Close after accepted receipt; show any advisory"]
  Commit -->|refused| Refusal["Form error; stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Canonical read may already show new assignee; no replay"]
```

External assignees have no Hours / day control and save zero hours. Moving to a person can require a valid workload, according to the form’s scheduling mode. The form's opening row timestamp travels with the edit and the server refuses a stale row, as traced in [US-ALL-02](US-ALL-02-edit.md). Ignore working days can bypass the working-day check for a reassignment. Availability dates, time off and applicable closures still constrain the new start. The pointer gesture uses [allocation.reassign](../scheduler/US-SCH-06-reassign-drag.md).

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [AllocationTargetFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationTargetFields.tsx#L26)
- [allocationDialogSelection.ts](../../../apps/frontend/src/components/scheduler/allocationDialogSelection.ts#L204)
- [useAllocationDialogState.ts](../../../apps/frontend/src/components/scheduler/useAllocationDialogState.ts#L218)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L126)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L224)
- [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L187)
- [planningActions.ts](../../../apps/frontend/src/store/planningActions.ts#L383)
- [planningSessionSlice.ts](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L153)
- [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts#L214)
- [entity_write_service.ts](../../../apps/backend/app/services/planning/entity_write_service.ts#L131)
- [allocation_start_availability.spec.ts](../../../apps/backend/tests/functional/planning/allocation_start_availability.spec.ts#L95)
