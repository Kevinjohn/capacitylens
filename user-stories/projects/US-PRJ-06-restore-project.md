# US-PRJ-06 — Restore an archived project

As an Editor, I want to restore an archived project so that its active work returns to the catalogue and schedule.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Projects screen → Archived projects → Restore
**Documentation:** [Projects guide](../../docs-src/using/projects.md)
**Source:** [ProjectList.tsx](../../apps/frontend/src/components/projects/ProjectList.tsx) · [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived project has an accessible **Restore** control. The Owner/Admin list disables its Restore controls during the operation. The Editor list is hidden while planning is writing and returns when planning is ready and its archive read supplies rows. Selecting it clears the archive status. The project returns to active views when its parent and other requirements are active.
- A row hidden only by an archived parent reads **Hidden because {type} {name} is archived.** and offers **View archived parent**, which links to the parent’s archived row; restoring the parent reveals descendants that remain active.

## User flow

```mermaid
flowchart TD
  A["Open Archived projects"] --> Load{"Archive data available?"}
  Load -->|Editor read failed| Inline["See inline error"]
  Load -->|privileged read denied| Hide["Section disappears"]
  Load -->|other privileged error| Notice["See error notice"]
  Load -->|yes| List["Inspect archived rows"]
  List -->|hidden only by an archived parent| Parent["Follow View archived parent when available"]
  List -->|directly archived, choose Restore| Try["Request restore"]
  Try -->|accepted| Done["Record can return to active views when its dependencies are active"]
  Try -->|company changed before dispatch| Skip["Restore does not start"]
  Try -->|refused| Refusal["See the outcome of the shared write flow"]
  Try -->|unconfirmed| Unknown["Check whether Restore took effect"]
```

## Code flow

```mermaid
flowchart TD
  Entry["ProjectList mounts ArchivedEntitySection"] --> Role{"Effective archive access"}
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
  Rows -->|hidden by ancestor, or parent link on direct archive| Parent["Available parent link navigates to its page with the archived row fragment"]
  Rows -->|directly archived, Restore clicked| Lock["useExclusiveOperation prevents a second restore. Editor rows hide when planning leaves ready"]
  Lock --> Send["useLifecycleOperations.restore queues the change"]
  Send -->|company changed| Skip["Skip dispatch"]
  Send -->|same current company| Writer["Send catalogue.restore with endsHistory; transitionLifecycle checks a scoped archived row and clears archivedAt"]
  Writer -->|accepted receipt| Applied["Planning cache applies the eligible active projection"]
  Applied --> Refresh["invalidateInactiveReads requests archive reload"]
  Writer -->|send resolves without a receipt| Refresh
  Writer -->|write rejects| Error["Planning cache owns reconciliation. useLifecycleOperations raises an error notice"]
```

[Archived records](../REFERENCE.md#archived-records) traces the two read gates and projections. Editor receives recoverable identities and their parent flags. A directly archived row can still be hidden by another archived dependency after restore. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers write authority, archive refusal and canonical refresh.

**Code references:**

- [ProjectList](../../apps/frontend/src/components/projects/ProjectList.tsx#L97)
- [ArchivedEntitySection](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L281)
- [Editor archive gate](../../apps/frontend/src/hooks/useArchiveRecovery.ts#L17)
- [Privileged archive gate and errors](../../apps/frontend/src/hooks/useInactiveCompanyData.ts#L22)
- [useLifecycleOperations](../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53)
- [Catalogue lifecycle writer](../../apps/backend/app/services/planning/planning_writer_service.ts#L73)
- [Archive recovery tests](../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L341)
- [Archived records](../REFERENCE.md#archived-records)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
