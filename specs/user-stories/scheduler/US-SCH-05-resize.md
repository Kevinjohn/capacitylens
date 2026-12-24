# US-SCH-05 — Resize an allocation with its grip handles

As an Editor, I want to resize an allocation by its edge so that I can change its date range directly on the Schedule.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Dragging either edge changes the allocation date range by whole days. Unless Ignore working days is set, an edge dropped on a non-working day moves on to the next working day in the drag direction. The booking stays on its row.
- The dragged edge cannot cross the opposite edge. When snapping is needed after an over-drag, it uses an eligible working day within the original range. A resource with no effective working day can block the resize before date calculation unless the override applies. The server checks changed placement against personal availability on the scheduled dates.
- In Hours mode, a resize keeps the hours per day. In Days mode, it keeps the total work where the span has working days to measure, up to 24 hours per day, and shows a warning when that limit cuts the total.
- While the write is pending, the proposed bar is faded, marked busy and has pointer interaction disabled. A refusal restores the confirmed placement. A row conflict can refresh the Schedule and restore write availability without a separate warning. A 403 generally uses the shell’s refusal alert. Other surfaced errors can produce a caller notice. An accepted change can still leave an error if the follow-up read fails.

During a gesture, the store supplies the current confirmed row timestamp for the write. [Sequencing and recovery](US-SCH-21-sequence-and-confirm-schedule-changes.md) covers waiting writes and an unconfirmed reply.

## User flow

```mermaid
flowchart TD
  A["In Work mode an Editor drags an allocation edge"] --> Preview["The preview shows the proposed span"]
  Preview -->|Cancel or unchanged placement| Idle["Clear the preview"]
  Preview -->|Release below drag threshold| Edit["Open Edit allocation"]
  Preview -->|release| Release["Check the final drop"]
  Release -->|preflight refused| Blocked["An ineffective week without override can block the resize"]
  Release -->|eligible change| Pending["Proposed dates and any changed hours are shown on the pending bar"]
  Pending -->|accepted| Saved["See the resized booking, Allocation moved and any cap warning"]
  Pending -->|403 or other surfaced refusal| Error["Confirmed placement returns. The shell or action can show the refusal"]
  Pending -->|Row conflict or other ordinary 409| Conflict["Canonical refresh can restore the confirmed bar silently"]
  Pending -->|unconfirmed| Unknown["Check the Schedule to see whether the booking changed"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```
