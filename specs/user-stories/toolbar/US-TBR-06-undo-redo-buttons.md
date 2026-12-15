# US-TBR-06 — Undo / Redo toolbar buttons

As an Editor, I want toolbar Undo and Redo controls so that I can reverse or reapply a planning change without a keyboard shortcut.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- **Undo** and **Redo** reverse and reapply eligible acknowledged planning changes. They are shown only for writers. A direction is enabled when planning is ready and the server last reported an available step for this page’s history.
- Each history entry is available for two hours after its change is committed. Undo creates a fresh redo entry with its own two-hour lifetime. Expired entries, entries without a valid commit timestamp or with a future timestamp, and every entry beneath one of them in the same direction are silently omitted when the server reads history; the fresh entries above them stay available.
- History belongs to the current page, signed-in session and company revision. Up to 50 entries are retained for the last writer. A same-revision re-read can keep them. Reloading, a different writer or lost acknowledgement can end the sequence. Client history availability can disappear while an obsolete server record remains. The server discards history for changes it cannot reverse, privacy, code-name or activity-kind changes that clear recovery, anonymisation and import.
- A completed step shows a short toast: “Change undone.” or “Change redone.”
- When the server no longer holds the step (`E_EMPTY_HISTORY`, usually because the entry is more than two hours old), the Undo or Redo warning says nothing was undone or redone and gives the respective two-hour limit; the button then greys out after the refresh.
- A 401 drops planning scope and rechecks sign-in. Other definite refusals start a read to reconcile history availability. A stale revision, other 409 or 403 can reconcile without a visible notice: the toolbar suppresses its toast and the refresh can clear the shell refusal. Other errors can have a caller notice. Only eligible refused steps trigger server-side cleanup. A lost/invalid receipt or reused mutation identity can leave the result uncertain, so the application reads without replay and asks the user to check the current plan.

## User flow

```mermaid
flowchart TD
  OPEN["Inspect Undo and Redo on Schedule"] --> READY{"Is that direction available?"}
  READY -->|No, including expired history| DISABLED["Button stays disabled"]
  READY -->|Yes| SELECT["Select Undo or Redo"]
  SELECT -->|Acknowledged| RESULT["The reversed or reapplied change can appear with a Change undone or redone toast"]
  SELECT -->|Step expired| EXPIRED["Warning toast: nothing was undone or redone; two-hour limit"]
  SELECT -->|Stale revision, other 409 or 403| SILENT["The latest data and history availability can return silently"]
  SELECT -->|Other surfaced refusal| REPORT["The shell or toolbar can show the error. Refreshed data supplies history availability"]
  SELECT -->|Session lost| SIGNIN["App rechecks sign-in"]
  SELECT -->|Unconfirmed| CHECK["Check current planning data before trying again"]
  RESULT -->|Required fallback read still pending or failed| DISABLED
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
  ROUTE -->|Refused| ACCESS["Return route access refusal"]
  CTRL -->|Request invalid| INPUT["Return request validation refusal"]
  CTRL -->|Valid| SERVICE["runPlanningHistoryStep enters withActor. stepPlanningHistory checks access, mutation identity and revision"]
  SERVICE --> PICK["PlanningHistoryService.readHistory checks ownership and revision and filters unusable entries; PlanningService selects the stored intent"]
  PICK -->|Intent commits| COMMIT["Commit rows, mutation identity, audit and revision. writeHistory timestamps the new entry when retained; return projected receipt"]
  PICK -->|Step refuses| ROLLBACK["Roll back the actor transaction"]
  SERVICE -->|Access, identity, revision or other refusal| ROLLBACK
  ROLLBACK --> WHICH{"ValidationRefusalException or nonexcluded PlanningOperationException?"}
  WHICH -->|No| REFUSE["Return step refusal"]
  WHICH -->|Yes| CLEANUP["Run abandonPlanningHistory in a new actor transaction. Resolve live access and delete only matching ownership and revision"]
  CLEANUP -->|Cleanup resolves| REFUSE
  CLEANUP -->|Cleanup rejects| CLEANERR["Return cleanup failure after the step rolled back"]
  COMMIT --> REC{"acceptReceipt validates the reply"}
  REC -->|Valid and context still current| ACK["Reconcile rows and history through contiguous receipt or fallback read"]
  REC -->|Invalid| UNKNOWN
  ACK --> DONE["runHistoryStepWithNotice shows Change undone or redone if still in scope"]
  ACCESS --> FAIL["planningCache.settleFailure classifies the request failure"]
  INPUT --> FAIL
  REFUSE --> FAIL
  CLEANERR --> FAIL
  UNDO -->|No reply| FAIL
  REDO -->|No reply| FAIL
  FAIL -->|401| AUTH["Drop planning scope and recheck sign-in"]
  FAIL -->|Reused identity, timeout, lost reply or server error| UNKNOWN["settleUnconfirmed switches history ID and reads without replay"]
  FAIL -->|Other definite refusal| CACHE["Reconcile history availability from server"]
  CACHE -->|E_EMPTY_HISTORY| EXPIRED["runHistoryStepWithNotice shows the expiry warning"]
  CACHE -->|Stale revision, other 409 or 403 and refresh succeeds| QUIET["History availability returns without caller toast"]
```

A failed cleanup can itself return a failure after the primary step rolled back. Request validation precedes the service, and only eligible exceptions from inside the actor transaction can start cleanup. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for scope loss, replay prevention, acknowledgement and readiness.

**Code references:** [planning_undo_controller.ts:15](../../../apps/backend/app/controllers/planning_undo_controller.ts#L15) · [planning_redo_controller.ts:15](../../../apps/backend/app/controllers/planning_redo_controller.ts#L15) · [planning_history_step_service.ts:23](../../../apps/backend/app/services/planning/planning_history_step_service.ts#L23) · [planning_history_service.ts:62](../../../apps/backend/app/services/planning/planning_history_service.ts#L62) · [planning_history_service.ts:107](../../../apps/backend/app/services/planning/planning_history_service.ts#L107) · [planningCache.ts:622](../../../apps/frontend/src/data/planning/planningCache.ts#L622)

- [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx#L13)
- [planningHistoryNotice.ts](../../../apps/frontend/src/store/planningHistoryNotice.ts#L10)
- [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L58)
- [planningReadiness.ts](../../../apps/frontend/src/data/planning/planningReadiness.ts#L14)
- [planningSessionSlice.ts](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L219)
- [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts#L620)
- [planningTransport.ts](../../../apps/frontend/src/data/planning/planningTransport.ts#L126)
- [planning_undo_controller.ts](../../../apps/backend/app/controllers/planning_undo_controller.ts#L8)
- [planning_redo_controller.ts](../../../apps/backend/app/controllers/planning_redo_controller.ts#L8)
- [planning_history_step_service.ts](../../../apps/backend/app/services/planning/planning_history_step_service.ts#L20)
- [planning_service.ts](../../../apps/backend/app/services/planning_service.ts#L233)
- [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts#L526)
- [history.spec.ts](../../../apps/backend/tests/functional/planning/history.spec.ts#L204)
- [SchedulerToolbar.test.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.test.tsx#L490)
