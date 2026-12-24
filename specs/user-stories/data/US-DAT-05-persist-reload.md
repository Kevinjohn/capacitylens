# US-DAT-05 — Keep server changes after reload

As a company member, I want saved planning changes to persist after reload so that committed work remains available.

**Status:** Current
**Access:** Member with permission for the planning action. Reading the saved data requires authorised company access.
**Entry:** Save a planning edit or reopen company planning
**Documentation:** [Connection errors](../../docs/using/settings.md#connection-errors)
**Source:** [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts); [planning_service.ts](../../../apps/backend/app/services/planning_service.ts)

## Acceptance criteria

- A committed planning change remains after reload, including in the disposable demo while it is running. The browser reads the server state. Device display preferences have a separate local store.
- An ordinary refusal reports the error. A stale edit cancels queued writes and requests a fresh read. The conflict can resolve silently. A 401 clears company planning data and checks the session. A 403 alone leaves the previously accepted rows and history in place. A later company-directory check can remove the company if access has ended.
- When a reply is lost or does not establish the outcome, the app rereads the server and asks the person to check the change. It never automatically resends the write. A read failure remains visible until a successful read. Reload the page to try again.
- A confirmed edit can still be awaiting a read that reconciles the committed rows. If that read fails, further writes wait for successful reconciliation.

## User flow

```mermaid
flowchart TD
  edit["Save a planning edit"] -->|Accepted| confirmed["See the edit when the company view is reconciled"]
  edit -->|Stale write| stale["Review the latest data after reconciliation"]
  edit -->|Ordinary refusal| refused["Read the reason"]
  edit -->|Sign-in ended| lost["Recheck sign-in before opening company data"]
  edit -->|Outcome unclear| uncertain["Reread the company and check whether the edit is there"]
  confirmed --> reload["Reload → see the committed data"]
  confirmed -->|Required fallback read fails| retry["See the read error and reload the page to retry"]
  uncertain -->|Read fails| retry
  stale -->|Read fails| retry
```

## Code flow

```mermaid
flowchart TD
  action["Typed action calls planningSessionSlice.sendPlanningIntent"] --> availability["Check planning context, suspension and View as member state"]
  availability --> queued["Queue while a write is in flight; record the current revision at dispatch"]
  queued --> send["planningTransport sends intent, company, mutation ID and row verifier where applicable"]
  send --> server["PlanningMutationsController invokes authorized mutatePlanning"]
  server -->|Valid commit| receipt["acceptReceipt validates response and applies rows when its base matches the cache"]
  receipt -->|Current contiguous receipt with no company upsert and current company date| fast["Apply rows; abort older read; ready without rereading"]
  receipt -->|Other accepted receipt| read["Reread with current revision where available; snapshot may carry metadata only"]
  server -->|401| lose["Drop planning scope and revalidate auth"]
  server -->|403| forbidden["Report refusal and retain previously accepted rows and history"]
  server -->|Stale revision| stale["Record refusal, cancel queued writes and reread"]
  stale --> read
  server -->|Ordinary validation or business refusal| refusal["Keep returned message and code"]
  server -->|Committed mutation ID reused| uncertain["settleUnconfirmed cancels queued writes and rereads"]
  send -->|Unavailable, HTTP 408 or 5xx, unreadable or invalid success| uncertain
  receipt -->|Invalid receipt| uncertain
  uncertain --> read
  read -->|Accepted| settled["Read supplies access, revision, date and any changed rows"]
  settled -->|After uncertain write| check["Ask the person to check the change"]
  read -->|Failed| retry["Show read error until a successful read"]
  retry --> read
  reload["Page reload creates new page history"] --> snapshot["PlanningController.show reads persisted state for an authorized effective member"]
  snapshot --> settled
```

See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for the shared sender and response boundaries. A row verifier such as `expectedUpdatedAt`, when sent by the edit, is distinct from the company revision, which the browser keeps to check the reply and does not send. Schedule Undo and Redo are recorded from supported receipts in this page.

**Code references:** [planningActions.ts](../../../apps/frontend/src/store/planningActions.ts#L166) · [planningSessionSlice.ts](../../../apps/frontend/src/store/slices/planningSessionSlice.ts) · [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts) · [Receipt and write failures](../../../apps/frontend/src/data/planning/planningCache.ts#L495) · [planningTransport.ts](../../../apps/frontend/src/data/planning/planningTransport.ts) · [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L196) · [planning_service.ts](../../../apps/backend/app/services/planning_service.ts#L190) · [planning_controller.ts](../../../apps/backend/app/controllers/planning_controller.ts#L9)
