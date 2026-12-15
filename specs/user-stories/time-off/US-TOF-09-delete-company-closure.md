# US-TOF-09 — Delete a company closure

As an Editor, I want to remove a company closure so that its dates no longer reduce available capacity.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Time off → Company closures → Delete on a visible closure

**Documentation:** [time-off.md](../../docs/using/time-off.md)

**Source:** [CompanyClosureSection.tsx](../../../apps/frontend/src/components/time-off/CompanyClosureSection.tsx)

## Acceptance criteria

- **Delete {name} closure, {range}** opens **Delete closure?** (“Remove this company closure?”) with **Delete** and **Cancel**; Cancel keeps the closure.
- An accepted Delete removes that closure’s band. Capacity still accounts for other closures, personal absences and working days. Overlapping unavailable dates can stay unavailable. Eligible **Undo** restores the removed closure.
- While the request is pending, the dialog blocks another Delete, Cancel and Escape. A refused or uncertain Delete leaves the dialog open. Use **Delete** to retry when appropriate, or **Cancel** or Escape to dismiss.

## User flow

```mermaid
flowchart TD
  Row["Choose Delete on the closure"] --> Confirm["Review Delete closure? confirmation"]
  Confirm -->|Cancel| Closed["Dismiss and keep the saved row"]
  Confirm -->|Delete| Send["Wait for the response"]
  Send -->|accepted| Done["Closure band disappears; availability follows the remaining calendar"]
  Done -->|eligible Undo| Restored["Restore the closure and its capacity effect"]
  Send -->|refused| Error["Read error; prompt stays open for retry"]
  Send -->|unconfirmed| Unknown["Check whether removal took effect before retrying"]
  Error -->|retry| Send
  Error -->|Cancel or Escape| Closed
  Unknown -->|retry if needed| Send
  Unknown -->|Cancel or Escape| Closed
```

## Code flow

```mermaid
flowchart TD
  Row["ClosureItems Delete for planning writers"] --> Prompt["ConfirmRemoveDialog renders ConfirmDialog for selected closure"]
  Prompt -->|Cancel or Escape before confirming| Close["Dismiss prompt"]
  Prompt -->|confirm| Send["Confirm action awaits deleteClosure"]
  Send -->|row already missing locally or viewer guard| Close
  Send -->|row still owned and write allowed| Commit["closure.delete checks live write access and revision; deleteRows retains one restoration group"]
  Commit -->|accepted receipt| Capacity["Close and recompute capacity for remaining closures, absences and working days"]
  Capacity -->|eligible Undo| Restore["Apply the restoration group inverse"]
  Commit -->|known refusal| Error["Show error notice. Return the open confirmation to idle"]
  Commit -->|lost or invalid reply| Uncertain["Canonical read can remove closure; request still reports error"]
  Uncertain --> Error
  Error -->|confirm again| Send
  Error -->|Cancel or Escape| Close
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) traces write authority and response recovery. [Undo and Redo](../toolbar/US-TBR-06-undo-redo-buttons.md) covers the history control and recovery.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [CompanyClosureSection.tsx](../../../apps/frontend/src/components/time-off/CompanyClosureSection.tsx#L90)
- [dialogs.tsx](../../../apps/frontend/src/components/common/dialogs.tsx#L225)
- [ConfirmRemoveDialog.tsx](../../../apps/frontend/src/components/common/ConfirmRemoveDialog.tsx#L22)
- [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L319)
- [closure_intent_service.ts](../../../apps/backend/app/services/planning/handlers/closure_intent_service.ts#L35)
- [Deletion inverse](../../../apps/backend/app/services/planning/inverse.ts#L131)
- [availability.ts](../../../packages/shared/src/lib/capacity/availability.ts#L92)
- [CompanyClosureSection.test.tsx](../../../apps/frontend/src/components/time-off/CompanyClosureSection.test.tsx#L140)
