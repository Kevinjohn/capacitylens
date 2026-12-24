# US-ALL-04 — Delete an allocation

As an Editor, I want to delete an allocation that is no longer needed so that the Schedule stays current, with undo if I delete it by mistake.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`) → Work mode → work bar → Edit allocation → Delete

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx)

## Acceptance criteria

- In the Edit allocation dialog, **Delete** opens **Delete allocation?** with **Delete** and **Cancel**.
- For an allocation in a repeating series it opens **Delete repeated allocation?** with **Delete this occurrence** and **Cancel**. The same confirmation also offers the separate action [Delete this and future occurrences](US-ALL-12-delete-future-occurrences.md).
- **Cancel** keeps the allocation. A confirmed deletion removes only the selected allocation. Use **Undo** or ⌘Z / Ctrl+Z while the deletion is eligible for Undo.

## User flow

```mermaid
flowchart TD
  A["Open an allocation and choose Delete"] --> Confirm["Review the ordinary or repeated booking confirmation"]
  Confirm -->|Cancel| Keep["Keep the saved booking"]
  Confirm -->|Delete or Delete this occurrence| Pending["Confirmation closes; affected bars can look pending"]
  Pending -->|row disappeared| Missing["No deletion request is sent"]
  Pending -->|accepted| Gone["The booking leaves the Schedule; Undo if available"]
  Pending -->|refused| Error["See the error in the edit form"]
  Pending -->|unconfirmed| Unknown["Check whether the booking is still present before trying again"]
  Gone -->|follow-up read fails| Refresh["Read error remains until a successful refresh"]
```
