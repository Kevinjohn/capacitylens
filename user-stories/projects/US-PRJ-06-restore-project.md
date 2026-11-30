# US-PRJ-06 — Restore an archived project

As an Editor, I want to restore an archived project so that its active work returns to the catalogue and schedule.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Projects screen → Archived projects → Restore
**Documentation:** [Projects guide](../../docs-src/using/projects.md)
**Source:** [ProjectList.tsx](../../apps/frontend/src/components/projects/ProjectList.tsx) · [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived project has an accessible **Restore** control. Selecting it clears the archive status. The project returns to active views when its parent and other requirements are active.
- A row hidden only by an archived parent reads **Hidden because {type} {name} is archived.** and offers **View archived parent**, which opens the parent’s archived row; restoring the parent reveals descendants that remain active. A row whose parent was permanently deleted reads **Hidden because {type} {name} is deleted.** with no link.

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
  Try -->|refused| Refusal["See the refusal notice"]
  Try -->|unconfirmed| Unknown["Check whether Restore took effect"]
```

## Code flow

```mermaid
flowchart TD
  Entry["ProjectList mounts ArchivedEntitySection"] --> Role{"Effective access and ready archive context"}
  Role -->|Editor using real identity| Recovery["useArchiveRecovery reads revision-keyed GET planning/archive with planning:write"]
  Role -->|Owner or Admin| Full["useInactiveCompanyData reads revision-keyed GET state includeInactive with members:manage"]
  Role -->|Viewer or view as member| Absent["Recovery section absent"]
  Recovery -->|failed| Inline["Render inline alert"]
  Full -->|403| Hide["Hide section"]
  Full -->|other error| Notice["Raise error notice"]
  Recovery -->|recoverable identities| Rows["ArchivedList renders returned rows"]
  Full -->|full projected inactive data| Rows
  Rows -->|hidden by ancestor, or parent link on direct archive| Parent["Available parent link opens its archived row"]
  Rows -->|directly archived, Restore clicked| Send["useLifecycleOperations.restore queues catalogue.restore with endsHistory"]
  Send -->|same current company| Writer["transitionLifecycle checks a scoped archived row and clears archivedAt"]
  Writer -->|accepted receipt| Refresh["invalidateInactiveReads starts reload; eligible records return through projection"]
  Writer -->|refused or uncertain| Error["Shared write flow owns recovery"]
```

[Archived records](../REFERENCE.md#archived-records) traces the two read gates and projections. Editor receives recoverable identities and their parent flags. Privileged rows can show resolved deleted parents. A directly archived row can still be hidden by another archived dependency after restore. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers write authority, archive refusal and canonical refresh.

**Code references:**

- [ProjectList](../../apps/frontend/src/components/projects/ProjectList.tsx#L97)
- [ArchivedEntitySection](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L281)
- [useLifecycleOperations](../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53)
- [Catalogue lifecycle writer](../../apps/backend/app/services/planning/planning_writer_service.ts#L73)
- [Archive recovery tests](../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L341)
- [Archived records](../REFERENCE.md#archived-records)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
