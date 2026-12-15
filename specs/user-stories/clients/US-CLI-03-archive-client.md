# US-CLI-03 — Archive a client

As an Editor, I want to archive a client so that its work leaves active views while remaining restorable.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Clients screen → client row → Archive {client name}
**Documentation:** [Clients and projects guide](../../docs/using/projects.md)
**Source:** [ClientList.tsx](../../../apps/frontend/src/components/clients/ClientList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- Selecting **Archive {name}** opens **Archive client?** with **Archive** and **Cancel** controls.
- The dialog explains that descendants are hidden and restorable, and states no count. After **Archive**, a notice reports the hidden projects, phases and allocations when there are any.
- **Cancel** closes the dialog without archiving. **Archive** archives the record.
- The archived record appears in its archived section with a **Restore** control. This archive ends Schedule Undo history.

## User flow

```mermaid
flowchart TD
  A["Choose Archive on the client row"] --> C["Archive client? confirmation"]
  C -->|Cancel| Close["Close confirmation and keep active row"]
  C -->|Archive| Send["Close confirmation and request archive"]
  Send -->|accepted| Done["Row leaves active list; see hidden projects, phases and allocations notice when applicable"]
  Done --> Read["Find the archived client when the archive read is available"]
  Send -->|refused| Error["See the refusal notice"]
  Send -->|unconfirmed| Unknown["Check whether the row was archived"]
```

## Code flow

```mermaid
flowchart TD
  Entry["ClientList opens ConfirmRemoveDialog for archive"] --> Confirm{"Confirmation action"}
  Confirm -->|Cancel| Close["Close without dispatch"]
  Confirm -->|Archive| Send["useLifecycleOperations.archive queues catalogue.archive with endsHistory"]
  Send -->|company no longer current| Skip["Skip dispatch"]
  Send -->|same company| Srv["transitionLifecycle requires an active scoped client and sets archivedAt"]
  Srv -->|accepted receipt| Done["acceptReceipt applies the active projection; dependent projects, phases, activities, placeholders and bookings leave active views"]
  Done --> Refresh["useLifecycleOperations calls invalidateInactiveReads; receipt can show newly hidden counts"]
  Srv -->|write rejects| Error["Planning cache reconciles when applicable. useLifecycleOperations raises an error notice"]
```

Only the client row gets `archivedAt`. Its active projection hides dependent projects, phases, activities, placeholders and bookings without removing the stored links. The queued callback checks that the active company still matches before dispatch. The confirmation closes immediately. Restore is available from the archive. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers the acknowledged, refused and unconfirmed write outcomes. [Archived records](../REFERENCE.md#archived-records) traces the role-specific archive reads.

**Code references:**

- [ClientList](../../../apps/frontend/src/components/clients/ClientList.tsx#L128)
- [ConfirmRemoveDialog](../../../apps/frontend/src/components/common/ConfirmRemoveDialog.tsx#L44)
- [Catalogue lifecycle writer](../../../apps/backend/app/services/planning/planning_writer_service.ts#L73)
- [Archive projection](../../../packages/shared/src/domain/lifecycle/projection.ts#L36)
- [Impact notice](../../../apps/frontend/src/lib/archiveImpactCopy.ts#L14)
- [useLifecycleOperations](../../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53)
- [Archived records](../REFERENCE.md#archived-records)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
