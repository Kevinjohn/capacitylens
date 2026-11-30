# US-TBR-06 — Undo / Redo toolbar buttons

As an Editor, I want toolbar Undo and Redo controls so that I can reverse or reapply a planning change without a keyboard shortcut.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [SchedulerToolbar.tsx](../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- **Undo** and **Redo** reverse and reapply eligible acknowledged planning changes. They are shown only for writers. A direction is enabled when planning is ready and the server last reported an available step for this page’s history.
- History belongs to the current page, signed-in session and company revision. Up to 50 entries are retained for the last writer. A same-revision re-read can keep them. Reloading, a different writer or lost acknowledgement can end the sequence. The server discards history for changes it cannot reverse, privacy, code-name or activity-kind changes that clear recovery, anonymisation and import.
- Confirmed refusal is reported and a fresh read supplies the resulting history availability. Only eligible refused steps trigger server-side cleanup. A lost/invalid receipt or reused mutation identity can leave the result uncertain, so the application reads without replay and asks the user to check the current plan.

## User flow

```mermaid
flowchart TD
  OPEN["Inspect Undo and Redo on Schedule"] --> READY{"Is that direction available?"}
  READY -->|No| DISABLED["Button stays disabled"]
  READY -->|Yes| SELECT["Select Undo or Redo"]
  SELECT -->|Acknowledged| RESULT["The reversed or reapplied change can appear"]
  SELECT -->|Refused| REPORT["Notice explains the problem; updated history follows the server check"]
  SELECT -->|Unconfirmed| CHECK["Check current planning data before trying again"]
  RESULT -->|Canonical read still pending or failed| DISABLED
```

## Code flow

```mermaid
flowchart TD
  UI["SchedulerToolbar checks canEdit and isPlanningHistoryReady for each direction"] --> STORE{"User selects a ready step"}
  STORE -->|Hidden, disabled or store/cache guard| NONE["No history request"]
  STORE -->|Undo| UNDO["planningSessionSlice.undoPlanning → planningCache.step → api.planning_undo.store"]
  STORE -->|Redo| REDO["planningSessionSlice.redoPlanning → planningCache.step → api.planning_redo.store"]
  UNDO --> ROUTE["Admitted effective guard and company membership precede controllers"]
  REDO --> ROUTE
  ROUTE -->|Allowed| CTRL["Undo or Redo controller validates params and body before calling runPlanningHistoryStep with signIn, companyId, step and input"]
  ROUTE -->|Refused| REFUSE
  CTRL -->|Request invalid| REFUSE["Return validation refusal"]
  CTRL -->|Valid| SERVICE["runPlanningHistoryStep enters withActor. stepPlanningHistory checks access, mutation identity and revision"]
  SERVICE --> PICK["Find current company, actor, session, history ID and revision; apply stored inverse or forward"]
  PICK -->|Success| COMMIT["Commit rows, audit, revision and updated history; return projected receipt"]
  PICK -->|Eligible domain or Vine refusal| CLEANUP["Roll back primary transaction, then re-authorize and abandon matching history in a separate transaction"]
  PICK -->|Empty or other refusal| REFUSE
  SERVICE -->|Stale or reused identity, or other ineligible refusal| REFUSE
  CLEANUP --> REFUSE
  COMMIT --> ACK["acceptReceipt applies eligible rows then attempts canonical read for availability"]
  REFUSE -->|Definite current refusal| CACHE["planningCache records refusal and reconciles history"]
  REFUSE -->|Reused identity| UNKNOWN["settleUnconfirmed switches history ID and reads without replay"]
  COMMIT -->|Invalid receipt| UNKNOWN
  UNDO -->|No answer, timeout or server failure| UNKNOWN
  REDO -->|No answer, timeout or server failure| UNKNOWN
```

A failed cleanup can itself return a failure after the primary step rolled back. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for scope loss, replay prevention, acknowledgement and readiness.

**Code references:** [planning_undo_controller.ts:15](../../apps/backend/app/controllers/planning_undo_controller.ts#L15) · [planning_redo_controller.ts:15](../../apps/backend/app/controllers/planning_redo_controller.ts#L15) · [planning_history_step_service.ts:23](../../apps/backend/app/services/planning/planning_history_step_service.ts#L23) · [planningCache.ts:622](../../apps/frontend/src/data/planning/planningCache.ts#L622) ·

- [SchedulerToolbar.tsx](../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx#L14)
- [SchedulerToolbarSections.tsx](../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L54)
- [planningReadiness.ts](../../apps/frontend/src/data/planning/planningReadiness.ts#L14)
- [planningSessionSlice.ts](../../apps/frontend/src/store/slices/planningSessionSlice.ts#L199)
- [planningCache.ts](../../apps/frontend/src/data/planning/planningCache.ts#L620)
- [planningTransport.ts](../../apps/frontend/src/data/planning/planningTransport.ts#L126)
- [planning_undo_controller.ts](../../apps/backend/app/controllers/planning_undo_controller.ts#L8)
- [planning_redo_controller.ts](../../apps/backend/app/controllers/planning_redo_controller.ts#L8)
- [planning_history_step_service.ts](../../apps/backend/app/services/planning/planning_history_step_service.ts#L20)
- [planning_service.ts](../../apps/backend/app/services/planning_service.ts#L233)
- [planningCache.ts](../../apps/frontend/src/data/planning/planningCache.ts#L526)
- [history.spec.ts](../../apps/backend/tests/functional/planning/history.spec.ts#L204)
- [SchedulerToolbar.test.tsx](../../apps/frontend/src/components/scheduler/SchedulerToolbar.test.tsx#L456)
