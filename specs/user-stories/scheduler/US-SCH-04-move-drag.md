# US-SCH-04 — Move an allocation by dragging its body

As an Editor, I want to drag an allocation along its lane so that I can change its dates without changing its assignee.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Dragging an allocation body moves it by whole days on the same resource. Unless Ignore working days is set, a moved start that falls on a non-working day moves on to the next working day in the drag direction, and a booking with measurable working-day duration keeps that duration. With Ignore working days or no measurable source workdays, the move keeps the literal calendar length.
- The resulting bar shows the updated dates.
- While the write is pending, the proposed bar is faded, marked busy and has pointer interaction disabled. A refusal restores the confirmed placement. A row conflict can refresh the Schedule and restore write availability without a separate warning. A 403 generally uses the shell’s refusal alert. Other surfaced errors can produce a caller notice. An accepted change can still leave an error if the follow-up read fails.

During a gesture, the store supplies the current confirmed row timestamp for the write. [Sequencing and recovery](US-SCH-21-sequence-and-confirm-schedule-changes.md) covers waiting writes and an unconfirmed reply.

## User flow

```mermaid
flowchart TD
  A["In Work mode an Editor drags a booking body along the same row"] --> Preview["The preview shows the proposed dates"]
  Preview -->|Cancel| Idle["Clear the preview"]
  Preview -->|Release below drag threshold| Edit["Open Edit allocation"]
  Preview -->|release| Release["Check the final drop"]
  Release -->|No change| Idle
  Release -->|Same row, or no different target and a horizontal change| Pending["Proposed dates are shown on the pending bar"]
  Pending -->|accepted| Saved["See moved booking and any advisory"]
  Pending -->|403 or other surfaced refusal| Error["Confirmed placement returns. The shell or action can show the refusal"]
  Pending -->|Row conflict or other ordinary 409| Conflict["Canonical refresh can restore the confirmed bar silently"]
  Pending -->|unconfirmed| Unknown["Check the Schedule to see whether the booking changed"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```
