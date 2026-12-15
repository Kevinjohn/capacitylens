# US-PRJ-03 — Archive a project

As an Editor, I want to archive a project so that its work leaves active views while remaining restorable.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Projects screen → project row → Archive {project name}
**Documentation:** [Guide](../../docs/using/projects.md)
**Source:** [ProjectList.tsx](../../../apps/frontend/src/components/projects/ProjectList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- Selecting **Archive {name}** opens **Archive project?** with **Archive** and **Cancel** controls.
- The confirmation says the project will be hidden from the Schedule and can be restored by an Owner, Admin or Editor. After an accepted archive, a separate notice shows how many phases or allocations were newly hidden when applicable.
- **Cancel** closes the dialog without archiving. **Archive** archives the record.
- The archived record appears in its archived section with a **Restore** control. This archive ends Schedule Undo history.

## User flow

```mermaid
flowchart TD
  A["Choose Archive on the project row"] --> C["Archive project? confirmation"]
  C -->|Cancel| Close["Close confirmation and keep active row"]
  C -->|Archive| Send["Close confirmation and request archive"]
  Send -->|accepted| Done["Row leaves active list; see hidden phases and allocations notice when applicable"]
  Done --> Read["Find the archived project when the archive read is available"]
  Send -->|refused| Error["See the refusal notice"]
  Send -->|unconfirmed| Unknown["Check whether the row was archived"]
```

## Code flow

```mermaid
flowchart TD
  Entry["ProjectList opens ConfirmRemoveDialog for archive"] --> Confirm{"Confirmation action"}
  Confirm -->|Cancel| Close["Close without dispatch"]
  Confirm -->|Archive| Send["useLifecycleOperations.archive queues catalogue.archive with endsHistory"]
  Send -->|company no longer current| Skip["Skip dispatch"]
  Send -->|same company| Srv["transitionLifecycle requires an active scoped project and sets archivedAt"]
  Srv -->|accepted receipt| Done["acceptReceipt applies the active projection; dependent phases, activities, placeholders, linked bookings and All projects bookings attributed to it leave active views"]
  Done --> Refresh["useLifecycleOperations calls invalidateInactiveReads; receipt can show newly hidden counts"]
  Srv -->|write rejects| Error["Planning cache reconciles when applicable. useLifecycleOperations raises an error notice"]
```

Only the project row gets `archivedAt`. Its active projection hides dependent phases, activities, placeholders, linked bookings and All projects bookings attributed to it without removing the stored links. The queued callback checks that the active company still matches before dispatch. The confirmation closes immediately. Restore is available from the archive. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers the acknowledged, refused and unconfirmed write outcomes. [Archived records](../REFERENCE.md#archived-records) traces the role-specific archive reads.

**Code references:**

- [ProjectList](../../../apps/frontend/src/components/projects/ProjectList.tsx#L153)
- [ConfirmRemoveDialog](../../../apps/frontend/src/components/common/ConfirmRemoveDialog.tsx#L44)
- [Catalogue lifecycle writer](../../../apps/backend/app/services/planning/planning_writer_service.ts#L73)
- [Archive projection](../../../packages/shared/src/domain/lifecycle/projection.ts#L36)
- [Confirmation copy](../../../apps/frontend/messages/en.json#L807)
- [Impact notice](../../../apps/frontend/src/lib/archiveImpactCopy.ts#L27)
- [useLifecycleOperations](../../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53)
- [Archived records](../REFERENCE.md#archived-records)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
