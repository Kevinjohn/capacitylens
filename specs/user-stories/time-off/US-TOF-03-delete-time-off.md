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
