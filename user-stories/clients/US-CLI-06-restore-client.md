# US-CLI-06 — Restore an archived client

As an Editor, I want to restore an archived client so that its active work returns to the catalogue and schedule.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Clients screen → Archived clients → Restore
**Documentation:** [Clients and projects guide](../../docs-src/using/projects.md)
**Source:** [ClientList.tsx](../../apps/frontend/src/components/clients/ClientList.tsx) · [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived client has an accessible **Restore** control. The Owner/Admin list disables its Restore controls during the operation. The Editor list is hidden while planning is writing and returns when planning is ready and its archive read supplies rows. Selecting it clears archive status. Dependent records return where they remain otherwise eligible.
- Clients have no parent record. When a client is the first archived ancestor of a project or activity, the archived list shows **Hidden because Client {name} is archived.** and **View archived parent**, which links to the client’s archived row. Restoring the client reveals otherwise eligible descendants.

## User flow

```mermaid
flowchart TD
  A["Open Archived clients"] --> Load{"Archive data available?"}
  Load -->|Editor read failed| Inline["See inline error"]
  Load -->|privileged read denied| Hide["Section disappears"]
  Load -->|other privileged error| Notice["See error notice"]
  Load -->|yes| List["Inspect archived rows"]
  List -->|directly archived, choose Restore| Try["Request restore"]
  Try -->|accepted| Done["Record can return to active views when its dependencies are active"]
  Try -->|company changed before dispatch| Skip["Restore does not start"]
  Try -->|refused| Refusal["See the outcome of the shared write flow"]
  Try -->|unconfirmed| Unknown["Check whether Restore took effect"]
```

## Code flow

```mermaid
flowchart TD
  Entry["ClientList mounts ArchivedEntitySection"] --> Role{"Effective archive access"}
  Role -->|Editor| EditorGate{"useArchiveRecovery: ready planning context for real identity with planning:write?"}
  EditorGate -->|yes| Recovery["Read revision-keyed GET planning/archive"]
  EditorGate -->|no| Absent
  Role -->|Owner or Admin| PrivGate{"useInactiveCompanyData: active company and members:manage?"}
  PrivGate -->|yes| Full["Read revision-keyed GET state includeInactive"]
  PrivGate -->|no| Absent
  Role -->|Viewer or view as member| Absent["Recovery section absent"]
  Recovery -->|failed| Inline["Render inline alert"]
  Full -->|403| Hide["Hide section without a notice"]
  Full -->|other error| Notice["Hide section and raise error notice"]
  Recovery -->|recoverable identities| Rows["ArchivedList renders returned rows"]
  Full -->|full projected inactive data| Rows
  Rows -->|directly archived, Restore clicked| Lock["useExclusiveOperation prevents a second restore. Editor rows hide when planning leaves ready"]
  Lock --> Send["useLifecycleOperations.restore queues the change"]
  Send -->|company changed| Skip["Skip dispatch"]
  Send -->|same current company| Writer["Send catalogue.restore with endsHistory; transitionLifecycle checks a scoped archived row and clears archivedAt"]
  Writer -->|accepted receipt| Applied["Planning cache applies the eligible active projection"]
  Applied --> Refresh["invalidateInactiveReads requests archive reload"]
  Writer -->|send resolves without a receipt| Refresh
  Writer -->|write rejects| Error["Planning cache owns reconciliation. useLifecycleOperations raises an error notice"]
```

[Archived records](../REFERENCE.md#archived-records) traces the two read gates and projections. Editor receives recoverable identities and their parent flags. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers write authority, archive refusal and canonical refresh.

**Code references:**

- [ClientList](../../apps/frontend/src/components/clients/ClientList.tsx#L84)
- [ArchivedEntitySection](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L281)
- [Editor archive gate](../../apps/frontend/src/hooks/useArchiveRecovery.ts#L17)
- [Privileged archive gate and errors](../../apps/frontend/src/hooks/useInactiveCompanyData.ts#L22)
- [useLifecycleOperations](../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53)
- [Catalogue lifecycle writer](../../apps/backend/app/services/planning/planning_writer_service.ts#L73)
- [Archive recovery tests](../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L341)
- [Archived records](../REFERENCE.md#archived-records)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
