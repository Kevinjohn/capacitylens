# US-SCH-07 — Reassigning onto a mismatched placeholder is rejected

As an Editor, I want a mismatched placeholder reassignment to be rejected so that work cannot drift from the placeholder’s bound project.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- A reassignment onto a placeholder bound to a different effective project is rejected. A drop that passes date preflight can briefly show a pending bar before the server refuses the reassignment. The effective project is the project of a Project-specific activity, or the project chosen for an All projects activity.
- The allocation stays unchanged and the user sees a reason.

During a gesture, the store supplies the current confirmed row timestamp for the write. [Sequencing and recovery](US-SCH-21-sequence-and-confirm-schedule-changes.md) covers waiting writes and an unconfirmed reply.

## User flow

```mermaid
flowchart TD
  A["Drop a booking onto a placeholder bound to another project"] --> Gate{"Drop dates eligible?"}
  Gate -->|no| Preflight["See placement explanation and keep original booking"]
  Gate -->|yes| Pending["Destination bar can appear pending while checking assignment"]
  Pending -->|project mismatch refused| Refused["See the reason and return to the original booking"]
  Pending -->|unconfirmed response| Unknown["Check the Schedule for the confirmed position"]
```
