# US-TBR-06 — Undo / Redo toolbar buttons

As an Editor, I want toolbar Undo and Redo controls so that I can reverse or reapply a planning change without a keyboard shortcut.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- **Undo** and **Redo** reverse and reapply recent acknowledged schedule edits (allocations and time off). They are shown only for writers. A direction is enabled when planning is `ready` (idle write queue) and the in-memory schedule history stack holds an entry in that direction.
- Up to 10 recent schedule actions are held in memory for the current page session. Reloading, switching companies, or receiving a remote revision advance clears the stack. Non-schedule edits (catalogue, resources, closures, settings) are not pushed onto the schedule undo stack. One that alters or hides bookings or time off, or archives a person, project or activity, clears it.
- Each undo or redo step runs as a standard typed planning mutation through `POST /api/v1/companies/:companyId/planning/mutations`, carrying `expectedUpdatedAt` on single-row updates and deletes to detect intervening edits. The value is the row’s timestamp as the page holds it when the step is sent, so several steps can follow one another on the same booking or time-off entry. Group deletes use their recorded IDs. Undo of a series-tail deletion recreates its bookings through separate writes.
- A completed step shows a short toast: “Change undone.” or “Change redone.”
- Undo and redo steps are serialized: pressing Undo/Redo while a write or another history step is in flight is ignored. A remote revision advance clears history. A thrown failure during multi-step replay also clears history, including after any earlier steps have already committed. The shared planning state handles stale conflicts and authorization refusals. Other surfaced errors show a notice.

## User flow

```mermaid
flowchart TD
  OPEN["Inspect Undo and Redo on Schedule"] --> READY{"Is planning ready and direction available?"}
  READY -->|No| DISABLED["Button stays disabled"]
  READY -->|Yes| SELECT["Select Undo or Redo"]
  SELECT -->|Committed| RESULT["Reversed or reapplied change lands with Change undone or redone toast"]
  SELECT -->|Row changed by teammate| CONFLICT["Schedule refreshes and stale history can clear"]
  SELECT -->|Session lost| SIGNIN["App rechecks sign-in"]
  SELECT -->|Unconfirmed| CHECK["Check current planning data before trying again"]
```

## Code flow

```mermaid
flowchart TD
  UI["SchedulerToolbar and globalShortcuts call runScheduleHistoryStep"] --> STORE["planningSessionSlice.stepScheduleHistory guards steppingHistory and ready phase"]
  STORE -->|Empty or busy| NONE["Return false"]
  STORE -->|Ready| EXEC["Replay step intents via planningCache.execute with readHeldUpdatedAt"]
  EXEC -->|Committed| SWAP["commitStep moves entry"]
  SWAP --> TOAST["Show Change undone or Change redone toast"]
  EXEC -->|Refused or partial failure| FAIL["Clear broken multi-step stack if needed and surface refusal"]
```

**Code references:** [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx#L14) · [scheduleHistoryActions.ts](../../../apps/frontend/src/components/app-shell/scheduleHistoryActions.ts#L7) · [globalShortcuts.ts](../../../apps/frontend/src/components/app-shell/globalShortcuts.ts#L34) · [scheduleHistory.ts](../../../apps/frontend/src/data/planning/scheduleHistory.ts#L1) · [planningSessionSlice.ts](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L183) · [scheduleHistory.test.ts](../../../apps/frontend/src/data/planning/scheduleHistory.test.ts#L1) · [useStore.scheduleHistory.test.ts](../../../apps/frontend/src/store/useStore.scheduleHistory.test.ts#L1)
