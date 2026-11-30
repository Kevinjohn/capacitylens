# US-DAT-05 — Keep server changes after reload

As a company member, I want saved planning changes to persist after reload so that committed work remains available.

**Status:** Current
**Access:** Member with permission for the planning action. Reading the saved data requires authorised company access.
**Entry:** Save a planning edit or reopen company planning
**Documentation:** [Connection errors](../../docs-src/using/settings.md#connection-errors)
**Source:** [planningCache.ts](../../apps/frontend/src/data/planning/planningCache.ts); [planning_service.ts](../../apps/backend/app/services/planning_service.ts)

## Acceptance criteria

- A committed planning change remains after reload, including in the disposable demo while it is running. The browser reads the server state. Device display preferences have a separate local store.
- A refused edit shows the reason. A stale edit triggers a reread so the person can review current data. If access is lost, the app stops showing that company's data and checks the session.
- When a reply is lost or does not establish the outcome, the app rereads the server and asks the person to check the change. It never automatically resends the write. A read failure remains visible and can be retried.
- A confirmed edit can still be awaiting the read that supplies Undo and Redo. If that read fails, retry it to reconcile the confirmed change.

## User flow

```mermaid
flowchart TD
  edit["Save a planning edit"] -->|Accepted| confirmed["See the edit when the company view is reconciled"]
  edit -->|Stale write| stale["Review the latest data and the refusal"]
  edit -->|Ordinary refusal| refused["Read the reason"]
  edit -->|Access lost| lost["Recheck access before opening company data"]
  edit -->|Outcome unclear| uncertain["Reread the company and check whether the edit is there"]
  confirmed --> reload["Reload → see the committed data"]
  confirmed -->|Follow-up read fails| retry["Retry the planning read"]
  uncertain -->|Read fails| retry
  stale -->|Read fails| retry
```

## Code flow

```mermaid
flowchart TD
  action["Typed action calls planningSessionSlice.sendPlanningIntent"] --> availability["Check ready planning context and permission"]
  availability --> send["planningTransport sends intent, company, base revision and mutation ID"]
  send --> server["PlanningMutationsController invokes authorized mutatePlanning"]
  server -->|Valid commit| receipt["acceptReceipt validates response and applies rows when its base matches the cache"]
  receipt -->|Accepted| read["Reread with current revision where available; snapshot may carry metadata only"]
  server -->|Company scope lost| lose["Drop planning scope and revalidate auth"]
  server -->|409 other than reused ID| stale["Record refusal and reread"]
  stale --> read
  server -->|Ordinary validation or business refusal| refusal["Keep returned message and code"]
  refusal -->|Explicit restoration-impact consent| send
  server -->|Committed mutation ID reused| uncertain["settleUnconfirmed rotates history ID and clears Undo/Redo availability"]
  send -->|Unavailable, HTTP 408 or 5xx, unreadable or invalid success| uncertain
  receipt -->|Invalid receipt| uncertain
  uncertain --> read
  read -->|Accepted| settled["Read supplies access, revision, date, history and any changed rows"]
  settled -->|After uncertain write| check["Ask the person to check the change"]
  read -->|Failed| retry["Show read error and allow retry"]
  retry --> read
  reload["Page reload creates new page history"] --> snapshot["PlanningController.show reads persisted state for an authorized effective member"]
  snapshot --> settled
```

See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for the shared sender and response boundaries. A row verifier such as `expectedUpdatedAt`, when sent by the edit, is distinct from the base company revision. Explicit restoration-impact confirmation resubmits the refused operation with the same mutation ID and the confirmed count.

**Code references:** [typedPlanningActions.ts](../../apps/frontend/src/store/typedPlanningActions.ts#L81) · [planningSessionSlice.ts](../../apps/frontend/src/store/slices/planningSessionSlice.ts#L138) · [planningCache.ts](../../apps/frontend/src/data/planning/planningCache.ts#L214) · [Receipt and write failures](../../apps/frontend/src/data/planning/planningCache.ts#L468) · [planningTransport.ts](../../apps/frontend/src/data/planning/planningTransport.ts#L56) · [AuthProvider.tsx](../../apps/frontend/src/auth/AuthProvider.tsx#L142) · [planning_service.ts](../../apps/backend/app/services/planning_service.ts#L233) · [planning_controller.ts](../../apps/backend/app/controllers/planning_controller.ts#L9)
