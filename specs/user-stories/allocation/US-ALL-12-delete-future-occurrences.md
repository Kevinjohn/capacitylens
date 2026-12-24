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
- **Delete this and future occurrences** removes all active bookings in the same series whose start is on or after the selected booking’s start date, including occurrences that now use a different assignee. Earlier bookings and other series remain. The request names the version of every booking it should remove; the server resolves the series and refuses the whole deletion if any of them changed or one is not named. The confirmation closes while saving. A usable **Undo** puts all the deleted bookings back in one request, or none of them.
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
