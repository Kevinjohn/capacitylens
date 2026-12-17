# US-PRJ-06 — Restore an archived project

As an Editor, I want to restore an archived project so that its active work returns to the catalogue and schedule.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Projects screen → Archived → Restore
**Documentation:** [Projects guide](../../docs/using/projects.md)
**Source:** [ProjectList.tsx](../../../apps/frontend/src/components/projects/ProjectList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived project has **Restore** (accessible name **Restore {name}**). All three writer roles use the same archive list. Restore is unavailable while an operation is pending. The archive query hides its rows while planning is writing, then shows applicable rows again when the planning context is ready. A read failure is shown inline. Selecting **Restore** clears the archive status. The project returns to active views when its dependencies are active.
- A row hidden only by an archived parent reads **Hidden because {type} {name} is archived.** and offers **View archived parent**, which links to the parent’s archived row; restoring the parent reveals descendants that remain active.
- Above 10 archived projects, **Search Archived projects** filters by name; results page 25 rows at a time. No matches show **Nothing matches** with **Clear search**.

Selecting **Restore** on a directly archived row queues the write immediately. Archive results carry no row timestamp, so a restore from the archive list sends no `expectedUpdatedAt` when the row is absent from the active slice. The server verifies company scope and current archive status.

## User flow

```mermaid
flowchart TD
  A["Select Archived on Projects"] --> Load{"Archive data available?"}
  Load -->|Read failed| Inline["See inline error"]
  Load -->|No rows or not ready| Hide["No archive rows appear"]
  Load -->|yes| List["Inspect archived rows"]
  List -->|More than 10 rows| Search["Search archived project names and move through pages of 25"]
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
  Entry["ProjectList mounts ArchivedEntitySection"] --> Role{"Effective archive access"}
  Role -->|Owner, Admin or Editor| Gate{"useArchiveRecovery: ready planning context for real identity with planning:write?"}
  Gate -->|yes| Recovery["Read planning/archive for the current company and planning revision"]
  Gate -->|no| Absent
  Role -->|Viewer or view as member| Absent["Archived section absent"]
  Recovery -->|failed| Inline["Render inline alert"]
  Recovery -->|role-projected rows| Rows["ArchivedList renders returned rows; ArchivedRows searches names and pages 25"]
  Rows -->|No search matches| NOMATCH["ClientPagedListContent shows Nothing matches and Clear search"]
  Rows -->|hidden by ancestor, or parent link on direct archive| Parent["Available parent link navigates to its page with the archived row fragment"]
  Rows -->|directly archived, Restore clicked| Lock["useExclusiveOperation prevents a second restore. Rows hide when planning leaves ready"]
  Lock --> Send["useLifecycleOperations.restore queues the change"]
  Send -->|company changed| Skip["Skip dispatch"]
  Send -->|same current company| Writer["Send catalogue.restore; transitionLifecycle checks scope, any supplied row timestamp and archive status, then clears archivedAt"]
  Writer -->|accepted receipt| Applied["Planning cache applies the eligible active projection"]
  Applied --> Refresh["invalidateInactiveReads requests archive reload"]
  Writer -->|write rejects| Error["Planning cache owns reconciliation. useLifecycleOperations raises an error notice"]
```

[Archived records](../REFERENCE.md#archived-records) traces the archive read gate and role projection. A directly archived row can still be hidden by another archived dependency after restore. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers write authority, archive refusal and canonical refresh.

**Code references:**

- [ProjectList](../../../apps/frontend/src/components/projects/ProjectList.tsx#L104)
- [ArchivedEntitySection](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L376)
- [Archive gate](../../../apps/frontend/src/hooks/useArchiveRecovery.ts#L13)
- [useLifecycleOperations](../../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53)
- [Catalogue lifecycle writer](../../../apps/backend/app/services/planning/planning_writer_service.ts#L79)
- [Archive recovery tests](../../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L360)
- [Archived records](../REFERENCE.md#archived-records)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
