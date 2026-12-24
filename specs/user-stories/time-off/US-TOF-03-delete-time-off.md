# US-TOF-03 — Delete a time-off entry (confirmed)

As an Editor, I want to confirm before deleting time off so that an accidental removal can be cancelled.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Time off → Personal time off → Delete on a visible entry

**Documentation:** [time-off.md](../../docs/using/time-off.md)

**Source:** [TimeOffList.tsx](../../../apps/frontend/src/components/time-off/TimeOffList.tsx)

## Acceptance criteria

- **Delete {name} time off from {start} to {end}** opens **Delete time off?** (“Remove this time-off entry?”) with **Delete** and **Cancel**; Cancel preserves the entry. Someone who can’t see time-off notes reads “Remove this time-off entry? If it has a note you can't see, Undo won't bring that note back.” The wording is the same whether or not a note is stored.
- An accepted Delete removes the entry from the list and Schedule. Eligible Undo can restore that entry, without a note the person could not see.
- While the request is pending, the dialog blocks another Delete, Cancel and Escape. A refused or uncertain Delete leaves the dialog open. Use **Delete** to retry when appropriate, or **Cancel** or Escape to dismiss.

## User flow

```mermaid
flowchart TD
  Row["Choose Delete on the time-off entry"] --> Confirm["Review Delete time off? confirmation"]
  Confirm -->|Cancel| Closed["Dismiss and keep the saved row"]
  Confirm -->|Delete| Send["Wait for the response"]
  Send -->|accepted| Done["Entry leaves the list and Schedule; eligible Undo can restore it"]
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
  Row["TimeOffList Delete for planning writers"] --> Prompt["ConfirmRemoveDialog renders ConfirmDialog for selected entry"]
  Prompt -->|Cancel or Escape before confirming| Close["Dismiss prompt"]
  Prompt -->|confirm| Send["Confirm action awaits deleteTimeOff"]
  Send -->|row already missing locally or viewer guard| Close
  Send -->|row still owned and write allowed| Commit["timeOff.delete checks live write access and expectedUpdatedAt; deletes the row"]
  Commit -->|accepted receipt| Close
  Commit -->|known refusal| Error["Show error notice. Return the open confirmation to idle"]
  Commit -->|lost or invalid reply| Uncertain["Canonical read can remove row; request still reports error"]
  Uncertain --> Error
  Error -->|confirm again| Send
  Error -->|Cancel or Escape| Close
```

An eligible Undo restores that individual row, except for a note the person could not see. The dialog blocks dismissal while the delete is pending. A settled failure restores Cancel and Escape.

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) traces write authority and response recovery.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [TimeOffList.tsx](../../../apps/frontend/src/components/time-off/TimeOffList.tsx#L199)
- [dialogs.tsx](../../../apps/frontend/src/components/common/dialogs.tsx#L225)
- [ConfirmRemoveDialog.tsx](../../../apps/frontend/src/components/common/ConfirmRemoveDialog.tsx#L22)
- [planningActions.ts](../../../apps/frontend/src/store/planningActions.ts#L493)
- [time_off_intent_service.ts](../../../apps/backend/app/services/planning/handlers/time_off_intent_service.ts#L77)
- [time-off.db.spec.ts](../../../e2e/time-off.db.spec.ts#L178)
