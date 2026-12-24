# US-SCH-06 — Reassign an allocation onto another resource

As an Editor, I want to drag an allocation onto another resource so that I can reassign work on the Schedule.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Dragging an allocation to another resource reassigns it when valid.
- The gesture measures working days against the source and re-places that span using the destination calendar. A straight drop proposes the original start. A horizontal change can move or snap the start. A straight drop can be refused when the destination does not work that day. Pending and confirmed bars appear at the destination when its row and the relevant dates are visible.
- The server also refuses the whole move when the start falls on the destination’s time off or a company closure, the dates fall outside its availability, or its bound project does not match.
- Work moved to an external party carries zero hours. In Hours or Days mode, zero-hour work moved to a person or placeholder takes the hours scheduled for the new start day, or eight hours when that day has none.
- While the write is pending, the proposed bar is faded, marked busy and has pointer interaction disabled. A refusal restores the confirmed placement. A row conflict can refresh the Schedule and restore write availability without a separate warning. A 403 generally uses the shell’s refusal alert. Other surfaced errors can produce a caller notice. An accepted change can still leave an error if the follow-up read fails.

During a gesture, the store supplies the current confirmed row timestamp for the write. [Sequencing and recovery](US-SCH-21-sequence-and-confirm-schedule-changes.md) covers waiting writes and an unconfirmed reply.

## User flow

```mermaid
flowchart TD
  A["In Work mode an Editor drags a booking onto a different resource"] --> Preview["Show target row and dates when the calendar allows. Otherwise preview on the source row"]
  Preview -->|Cancel| Idle["Clear the preview"]
  Preview -->|No different resource at release| Same["Follow same-row move or click-to-edit"]
  Preview -->|release| Release["Check the final drop"]
  Release -->|preflight refused| Blocked["The proposed destination start can be refused before sending"]
  Release -->|eligible change| Pending["Show a pending bar if its destination and dates are in view"]
  Pending -->|accepted| Saved["See the reassigned booking if it is in view, and any advisory"]
  Pending -->|403 or other surfaced refusal| Error["Confirmed placement returns. The shell or action can show the refusal"]
  Pending -->|Row conflict or other ordinary 409| Conflict["Canonical refresh can restore the confirmed bar silently"]
  Pending -->|unconfirmed| Unknown["Check the Schedule to see whether the booking changed"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```
