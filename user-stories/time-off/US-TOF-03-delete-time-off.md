# US-TOF-03 — Delete a time-off entry (confirmed)

As an Editor, I want to confirm before deleting time off so that an accidental removal can be cancelled.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Time off → Personal time off → Delete on a visible entry

**Documentation:** [time-off.md](../../docs-src/using/time-off.md)

**Source:** [TimeOffList.tsx](../../apps/frontend/src/components/time-off/TimeOffList.tsx)

## Acceptance criteria

- **Delete {name} time off from {start} to {end}** opens **Delete time off?** (“Remove this time-off entry?”) with **Delete** and **Cancel**; Cancel preserves the entry.
- An accepted Delete removes the entry from the list and Schedule. Eligible Undo can restore that entry.
- On a refused or uncertain Delete, the confirmation stays mounted for retry. Its Cancel and Escape dismissal remain suppressed after confirmation.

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
  Unknown -->|retry if needed| Send
```

## Code flow

```mermaid
flowchart TD
  Row["TimeOffList Delete for planning writers"] --> Prompt["ConfirmDialog for selected entry"]
  Prompt -->|Cancel or Escape before confirming| Close["Dismiss prompt"]
  Prompt -->|confirm| Send["ConfirmRemoveDialog awaits deleteTimeOff"]
  Send -->|row already missing locally or viewer guard| Close
  Send --> Commit["timeOff.delete checks live write access and revision; deleteRows retains one restoration group"]
  Commit -->|accepted receipt| Close
  Commit -->|known refusal| Error["Error notice; prompt stays mounted"]
  Commit -->|lost or invalid reply| Uncertain["Canonical read can remove row; request still reports error"]
  Uncertain --> Error
  Error -->|confirm again| Send
  Error -->|Cancel or Escape| Held["confirmingRef suppresses onCancel"]
```

An eligible Undo restores that individual row. The mounted prompt suppresses dismissal after a failed confirmed request, including a stale refusal that caused a refetch.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [TimeOffList.tsx](../../apps/frontend/src/components/time-off/TimeOffList.tsx#L151)
- [dialogs.tsx](../../apps/frontend/src/components/common/dialogs.tsx#L202)
- [ConfirmRemoveDialog.tsx](../../apps/frontend/src/components/common/ConfirmRemoveDialog.tsx#L22)
- [typedPlanningActions.ts](../../apps/frontend/src/store/typedPlanningActions.ts#L281)
- [time_off_intent_service.ts](../../apps/backend/app/services/planning/handlers/time_off_intent_service.ts#L66)
- [TimeOffList.test.tsx](../../apps/frontend/src/components/time-off/TimeOffList.test.tsx#L283)
