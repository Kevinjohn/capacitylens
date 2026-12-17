# US-ACT-05 — Restore an archived activity

As an Editor, I want to restore an archived activity so that its allocations return to active views.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Activities screen → Archived → Restore
**Documentation:** [Activities guide](../../docs/using/activities.md)
**Source:** [ActivityList.tsx](../../../apps/frontend/src/components/activities/ActivityList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived activity has **Restore** (accessible name **Restore {name}**). All three writer roles use the same archive list. Restore is unavailable while an operation is pending. The archive query hides its rows while planning is writing, then shows applicable rows again when the planning context is ready. A read failure is shown inline. Selecting **Restore** clears the archive status. The activity returns to active views when its dependencies are active.
- A row hidden only by an archived parent reads **Hidden because {type} {name} is archived.** and offers **View archived parent**, which opens the parent’s archived row; restoring the parent reveals descendants that remain active.
- Above 10 archived activities, **Search Archived activities** filters by name; results page 25 rows at a time. No matches show **Nothing matches** with **Clear search**.

Selecting **Restore** on a directly archived row queues the write immediately. Archive results carry no row timestamp, so a restore from the archive list sends no `expectedUpdatedAt` when the row is absent from the active slice. The server verifies company scope and current archive status.

## User flow

```mermaid
flowchart TD
  A["Select Archived on Activities"] --> Load{"Archive data available?"}
  Load -->|Read failed| Inline["See inline error"]
  Load -->|No rows or not ready| Hide["No archive rows appear"]
  Load -->|yes| List["Inspect archived rows"]
  List -->|More than 10 rows| Search["Search archived activity names and move through pages of 25"]
  Search -->|No matches| NOMATCH["See Nothing matches; Clear search restores the list"]
  Search -->|Directly archived row| Try
  List -->|hidden only by an archived parent| Parent["Follow View archived parent when available"]
  List -->|directly archived, choose Restore| Try["Request restore directly from the row"]
  Try -->|accepted| Done["Record can return to active views when its dependencies are active"]
  Try -->|company changed before dispatch| Skip["Restore does not start"]
  Try -->|refused| Refusal["See the outcome of the shared write flow"]
  Try -->|unconfirmed| Unknown["Check whether Restore took effect"]
```

## Code flow

```mermaid
flowchart TD
  Entry["ActivityList mounts ArchivedEntitySection"] --> Role{"Effective archive access"}
  Role -->|Owner, Admin or Editor| Gate{"useArchiveRecovery: ready planning context for real identity with planning:write?"}
  Gate -->|yes| Recovery["Read planning/archive for the current company and planning revision"]
  Gate -->|no| Absent["Archived section absent"]
  Role -->|Viewer or view as member| Absent
  Recovery -->|failed| Inline["Render inline alert"]
  Recovery -->|role-projected rows| Rows["ArchivedList renders returned rows; ArchivedRows searches names and pages 25"]
  Rows -->|No search matches| NOMATCH["ClientPagedListContent shows Nothing matches and Clear search"]
  Rows -->|hidden by ancestor, or parent link on direct archive| Parent["Available parent link opens its archived row"]
  Rows -->|directly archived, Restore clicked| Send["useExclusiveOperation prevents a second restore; useLifecycleOperations.restore queues the change and rows hide when planning leaves ready"]
  Send -->|company changed| Skip["Skip dispatch"]
  Send -->|same current company| Writer["Send catalogue.restore; transitionLifecycle checks scope, any supplied row timestamp and archive status, then clears archivedAt"]
  Writer -->|accepted receipt| Refresh["invalidateInactiveReads starts reload; eligible records return through projection"]
  Writer -->|refused or uncertain| Error["Shared write flow owns recovery"]
```

[Archived records](../REFERENCE.md#archived-records) traces the archive read gate and role projection. A directly archived row can still be hidden by another archived dependency after restore. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers write authority, archive refusal and canonical refresh.

**Code references:**

- [ActivityList](../../../apps/frontend/src/components/activities/ActivityList.tsx#L220)
- [ArchivedEntitySection](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L376)
- [Archive gate](../../../apps/frontend/src/hooks/useArchiveRecovery.ts#L13)
- [useLifecycleOperations](../../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53)
- [Catalogue lifecycle writer](../../../apps/backend/app/services/planning/planning_writer_service.ts#L79)
- [Archive recovery tests](../../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L360)
- [Archived records](../REFERENCE.md#archived-records)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
