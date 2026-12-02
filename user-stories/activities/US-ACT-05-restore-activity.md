# US-ACT-05 — Restore an archived activity

As an Editor, I want to restore an archived activity so that its allocations return to active views.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Activities screen → Archived activities → Restore
**Documentation:** [Activities guide](../../docs-src/using/activities.md)
**Source:** [ActivityList.tsx](../../apps/frontend/src/components/activities/ActivityList.tsx) · [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived activity has an accessible **Restore** control. The Owner/Admin list disables its Restore controls during the operation. The Editor list is hidden while planning is writing and returns when planning is ready and its archive read supplies rows. Selecting it clears the archive status. The activity returns to active views when its parent and other requirements are active.
- A row hidden only by an archived parent reads **Hidden because {type} {name} is archived.** and offers **View archived parent**, which opens the parent’s archived row; restoring the parent reveals descendants that remain active.

## User flow

```mermaid
flowchart TD
  A["Open Archived activities"] --> Load{"Archive data available?"}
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
  Entry["ActivityList mounts ArchivedEntitySection"] --> Role{"Effective archive access"}
  Role -->|Editor| EditorGate{"useArchiveRecovery: ready planning context for real identity with planning:write?"}
  EditorGate -->|yes| Recovery["Read revision-keyed GET planning/archive"]
  EditorGate -->|no| Absent["Recovery section absent"]
  Role -->|Owner or Admin| PrivGate{"useInactiveCompanyData: active company and members:manage?"}
  PrivGate -->|yes| Full["Read revision-keyed GET state includeInactive"]
  PrivGate -->|no| Absent
  Role -->|Viewer or view as member| Absent
  Recovery -->|failed| Inline["Render inline alert"]
  Full -->|403| Hide["Hide section without a notice"]
  Full -->|other error| Notice["Hide section and raise error notice"]
  Recovery -->|recoverable identities| Rows["ArchivedList renders returned rows"]
  Full -->|full projected inactive data| Rows
  Rows -->|hidden by ancestor, or parent link on direct archive| Parent["Available parent link opens its archived row"]
  Rows -->|directly archived, Restore clicked| Send["useExclusiveOperation prevents a second restore; useLifecycleOperations.restore queues the change and Editor rows hide when planning leaves ready"]
  Send -->|company changed| Skip["Skip dispatch"]
  Send -->|same current company| Writer["Send catalogue.restore with endsHistory; transitionLifecycle checks a scoped archived row and clears archivedAt"]
  Writer -->|accepted receipt| Refresh["invalidateInactiveReads starts reload; eligible records return through projection"]
  Writer -->|refused or uncertain| Error["Shared write flow owns recovery"]
```

[Archived records](../REFERENCE.md#archived-records) traces the two read gates and projections. Editor receives recoverable identities and their parent flags. A directly archived row can still be hidden by another archived dependency after restore. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers write authority, archive refusal and canonical refresh.

**Code references:**

- [ActivityList](../../apps/frontend/src/components/activities/ActivityList.tsx#L225)
- [ArchivedEntitySection](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L281)
- [Editor archive gate](../../apps/frontend/src/hooks/useArchiveRecovery.ts#L17)
- [Privileged archive gate and errors](../../apps/frontend/src/hooks/useInactiveCompanyData.ts#L22)
- [useLifecycleOperations](../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53)
- [Catalogue lifecycle writer](../../apps/backend/app/services/planning/planning_writer_service.ts#L73)
- [Archive recovery tests](../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L341)
- [Archived records](../REFERENCE.md#archived-records)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
