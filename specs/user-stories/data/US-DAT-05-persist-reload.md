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
