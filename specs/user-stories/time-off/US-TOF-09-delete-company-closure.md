# US-TOF-09 — Delete a company closure

As an Editor, I want to remove a company closure so that its dates no longer reduce available capacity.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Time off → Company closures → Delete on a visible closure

**Documentation:** [time-off.md](../../docs/using/time-off.md)

**Source:** [CompanyClosureSection.tsx](../../../apps/frontend/src/components/time-off/CompanyClosureSection.tsx)

## Acceptance criteria

- **Delete {name} closure, {range}** opens **Delete closure?** (“Remove this company closure?”) with **Delete** and **Cancel**; Cancel keeps the closure.
- An accepted Delete permanently removes that closure’s band. Capacity still accounts for other closures, personal absences and working days. Overlapping unavailable dates can stay unavailable.
- While the request is pending, the dialog blocks another Delete, Cancel and Escape. A refused or uncertain Delete leaves the dialog open. Use **Delete** to retry when appropriate, or **Cancel** or Escape to dismiss.

## User flow

```mermaid
flowchart TD
  Row["Choose Delete on the closure"] --> Confirm["Review Delete closure? confirmation"]
  Confirm -->|Cancel| Closed["Dismiss and keep the saved row"]
  Confirm -->|Delete| Send["Wait for the response"]
  Send -->|accepted| Done["Closure band disappears; availability follows the remaining calendar"]
  Send -->|refused| Error["Read error; prompt stays open for retry"]
  Send -->|unconfirmed| Unknown["Check whether removal took effect before retrying"]
  Error -->|retry| Send
  Error -->|Cancel or Escape| Closed
  Unknown -->|retry if needed| Send
  Unknown -->|Cancel or Escape| Closed
```
