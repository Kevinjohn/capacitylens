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
- Each undo or redo step is one typed planning mutation through `POST /api/v1/companies/:companyId/planning/mutations`, committed or refused as a whole. It names the timestamp of every row it changes (`expectedUpdatedAt`, or `expectedUpdatedAts` for a group delete), as the page holds it when the step is sent, so several steps can follow one another on the same booking or time-off entry and a teammate’s change to any of the rows is refused. Undo of a deletion and Redo of a creation put the same rows back with `allocation.restoreGroup` or `timeOff.restoreGroup`; IDs stay the same, except that a short imported ID is replaced.
- Undo returns a booking to its earlier person and dates even when that start is no longer one of the person’s working days. A new booking there is still refused.
- Undo restores what the page could see. A time-off note hidden from an Editor is not restored, and the [delete prompt](../time-off/US-TOF-03-delete-time-off.md) says so first.
- A completed step shows a short toast: “Change undone.” or “Change redone.”
- Undo and redo steps are serialized: pressing Undo/Redo while a write or another history step is in flight is ignored. A remote revision advance clears history. A refused step changes nothing. The shared planning state handles stale conflicts and authorization refusals. Other surfaced errors show a notice.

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
  STORE -->|Ready| EXEC["Send the step's one intent via planningCache.execute with withHeldTimestamps"]
  EXEC -->|Committed| SWAP["commitStep moves entry"]
  SWAP --> TOAST["Show Change undone or Change redone toast"]
  EXEC -->|Refused| FAIL["Change nothing and surface the refusal"]
```

**Code references:** [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx#L14) · [scheduleHistoryActions.ts](../../../apps/frontend/src/components/app-shell/scheduleHistoryActions.ts#L7) · [globalShortcuts.ts](../../../apps/frontend/src/components/app-shell/globalShortcuts.ts#L34) · [scheduleHistory.ts](../../../apps/frontend/src/data/planning/scheduleHistory.ts#L1) · [planningSessionSlice.ts](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L183) · [scheduleHistory.test.ts](../../../apps/frontend/src/data/planning/scheduleHistory.test.ts#L1) · [useStore.scheduleHistory.test.ts](../../../apps/frontend/src/store/useStore.scheduleHistory.test.ts#L1)
