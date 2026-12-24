# US-CLI-06 — Restore an archived client

As an Editor, I want to restore an archived client so that its active work returns to the catalogue and schedule.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Clients screen → Archived → Restore
**Documentation:** [Clients and projects guide](../../docs/using/projects.md)
**Source:** [ClientList.tsx](../../../apps/frontend/src/components/clients/ClientList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived client has **Restore** (accessible name **Restore {name}**). All three writer roles use the same archive list. Restore is unavailable while an operation is pending. The archive query hides its rows while planning is writing, then shows applicable rows again when the planning context is ready. A read failure is shown inline. Selecting **Restore** clears the archive status. The client returns to active views when its dependencies are active.
- Clients have no parent record. When a client is the first archived ancestor of a project or activity, the archived list shows **Hidden because Client {name} is archived.** and **View archived parent**, which links to the client’s archived row. Restoring the client reveals otherwise eligible descendants.
- Above 10 archived clients, **Search Archived clients** filters by name; results page 25 rows at a time. No matches show **Nothing matches** with **Clear search**.

Selecting **Restore** on a directly archived row queues the write immediately. Archive results carry no row timestamp, so a restore from the archive list sends no `expectedUpdatedAt` when the row is absent from the active slice. The server verifies company scope and current archive status.

## User flow

```mermaid
flowchart TD
  A["Select Archived on Clients"] --> Load{"Archive data available?"}
  Load -->|Read failed| Inline["See inline error"]
  Load -->|No rows or not ready| Hide["No archive rows appear"]
  Load -->|yes| List["Inspect archived rows"]
  List -->|More than 10 rows| Search["Search archived client names and move through pages of 25"]
  Search -->|No matches| NOMATCH["See Nothing matches; Clear search restores the list"]
  Search -->|Directly archived row| Try
  List -->|directly archived, choose Restore| Try["Request restore directly from the row"]
  Try -->|accepted| Done["Record can return to active views when its dependencies are active"]
  Try -->|company changed before dispatch| Skip["Restore does not start"]
  Try -->|refused| Refusal["See the outcome of the shared write flow"]
  Try -->|unconfirmed| Unknown["Check whether Restore took effect"]
```

## Code flow

```mermaid
flowchart TD
  Entry["ClientList mounts ArchivedEntitySection"] --> Role{"Effective archive access"}
  Role -->|Owner, Admin or Editor| Gate{"useArchiveRecovery: ready planning context for real identity with planning:write?"}
  Gate -->|yes| Recovery["Read planning/archive for the current company and planning revision"]
  Gate -->|no| Absent
  Role -->|Viewer or view as member| Absent["Archived section absent"]
  Recovery -->|failed| Inline["Render inline alert"]
  Recovery -->|role-projected rows| Rows["ArchivedList renders returned rows; ArchivedRows searches names and pages 25"]
  Rows -->|No search matches| NOMATCH["ClientPagedListContent shows Nothing matches and Clear search"]
  Rows -->|directly archived, Restore clicked| Lock["useExclusiveOperation prevents a second restore. Rows hide when planning leaves ready"]
  Lock --> Send["useLifecycleOperations.restore queues the change"]
  Send -->|company changed| Skip["Skip dispatch"]
  Send -->|same current company| Writer["Send catalogue.restore; transitionLifecycle checks scope, any supplied row timestamp and archive status, then clears archivedAt"]
  Writer -->|accepted receipt| Applied["Planning cache applies the eligible active projection"]
  Applied --> Refresh["invalidateInactiveReads requests archive reload"]
  Writer -->|write rejects| Error["Planning cache owns reconciliation. useLifecycleOperations raises an error notice"]
```

[Archived records](../REFERENCE.md#archived-records) traces the archive read gate and role projection. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers write authority, archive refusal and canonical refresh.

**Code references:**

- [ClientList](../../../apps/frontend/src/components/clients/ClientList.tsx#L85)
- [ArchivedEntitySection](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L376)
- [Archive gate](../../../apps/frontend/src/hooks/useArchiveRecovery.ts#L13)
- [useLifecycleOperations](../../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53)
- [Catalogue lifecycle writer](../../../apps/backend/app/services/planning/planning_writer_service.ts#L79)
- [Archive recovery tests](../../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L359)
- [Archived records](../REFERENCE.md#archived-records)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
