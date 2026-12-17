# US-ALL-12 — Delete the remaining occurrences of a repeating allocation

As an Editor, I want to delete a repeating booking from a chosen occurrence onward so that I can stop future work without removing its earlier occurrences.

**Status:** Current

**Access:** Editor, Admin or Owner with planning write access.

**Entry:** Schedule → Work mode → select a repeated bar → **Edit allocation** → **Delete** → **Delete this and future occurrences**.

**Documentation:** [Schedule work](../../docs/using/schedule-work.md)

**Source:** [AllocationFooter](../../../apps/frontend/src/components/scheduler/AllocationFooter.tsx#L11) · [RepeatedAllocationDeleteDialog](../../../apps/frontend/src/components/scheduler/RepeatedAllocationDeleteDialog.tsx#L16)

**Coverage:** [scheduleHistory.test.ts](../../../apps/frontend/src/data/planning/scheduleHistory.test.ts) · [allocation.db.spec.ts](../../../e2e/allocation.db.spec.ts)

## Acceptance criteria

- **Delete repeated allocation?** offers **Delete this and future occurrences**, **Delete this occurrence** and **Cancel**. **Cancel** keeps the saved series and returns to the edit form. [Delete this occurrence](US-ALL-04-delete.md) removes one booking.
- **Delete this and future occurrences** removes all active bookings in the same series whose start is on or after the selected booking’s start date, including occurrences that now use a different assignee. Earlier bookings and other series remain. The server checks the selected occurrence’s version and resolves the remaining dates from the current series. The confirmation closes while saving. A usable **Undo** recreates the deleted bookings as one history entry, with a separate create request for each booking. If a later recreation fails, earlier recreations can already be saved.
- A known refusal leaves the affected bookings in the plan and the edit form reports the failure if still open. If the result is uncertain, check the current Schedule before retrying. The edit form closes when the selected booking disappears from the planning data.

## User flow

```mermaid
flowchart TD
  EDIT["Open a repeated booking and select Delete"] --> PICK["Review Delete repeated allocation?"]
  PICK -->|Cancel| KEEP["Return to the edit form and keep the series"]
  PICK -->|Delete this occurrence| ONE["Delete only the selected booking"]
  PICK -->|Delete this and future occurrences| PENDING["Confirmation closes. Affected bars may appear pending"]
  PENDING -->|Accepted| DONE["The selected date and later bookings in the series disappear"]
  PENDING -->|Refused| ERR["Read the error in the edit form if still open"]
  PENDING -->|Unconfirmed| CHECK["Check which bookings remain before retrying"]
  DONE -->|Eligible Undo| RESTORE["Restore the deleted set"]
```

## Code flow

```mermaid
flowchart TD
  FOOTER["AllocationFooter mounts RepeatedAllocationDeleteDialog for a current series booking"] --> CHOOSE["onDeleteFuture calls createAllocationIntents.onDelete with future"]
  CHOOSE --> LOCAL["deleteSelectedAllocation closes confirmation and calls deleteAllocationSeriesFrom"]
  LOCAL -->|Missing row or read-only| STOP["No request"]
  LOCAL -->|Current row no longer belongs to a series| LOCALERROR["Report local error in edit form"]
  LOCAL -->|Current editable series| SEND["Send allocation.delete with scope future, selected ID and openedUpdatedAt"]
  SEND --> PENDING["applyPendingVisualOverlay marks locally matching bars"]
  SEND --> SERVER["Planning transaction checks live access and anchor expectedUpdatedAt"]
  SERVER --> RESOLVE["AllocationIntentService.delete uses resolveSeriesFrom on server data and hard-deletes the series tail"]
  RESOLVE -->|Committed receipt| RECONCILE["acceptReceipt reconciles removals. useAllocationDialogInputs closes if the selected row disappeared"]
  SERVER -->|Refused| ERROR["Report form error; a stale row refetches"]
  RESOLVE -->|Refused| ERROR
  SEND -->|Lost or invalid reply| UNKNOWN["Read canonical state without replay"]
  RECONCILE -->|Undo selected in session| UNDO["stepScheduleHistory replays an allocation.create per deleted booking with its series ID"]
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) traces receipt reconciliation, including a failed follow-up read. [Undo and Redo](../toolbar/US-TBR-06-undo-redo-buttons.md) owns client-side schedule recovery and failure outcomes.

**Code references:** [Delete confirmation](../../../apps/frontend/src/components/scheduler/RepeatedAllocationDeleteDialog.tsx#L16) · [Delete handler](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L262) · [Allocation store](../../../apps/frontend/src/store/planningActions.ts#L428) · [Pending deletion](../../../apps/frontend/src/components/scheduler/pendingVisualOverlay.ts#L109) · [Server series selection](../../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L21) · [Server deletion](../../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L162) · [Delete precondition](../../../apps/backend/app/services/planning/planning_writer_service.ts#L124) · [Schedule history](../../../apps/frontend/src/data/planning/scheduleHistory.ts)
