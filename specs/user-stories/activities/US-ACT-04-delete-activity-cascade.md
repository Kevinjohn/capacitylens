# US-ACT-04 — Archive an activity (allocations hidden)

As an Editor, I want to archive an activity so that its allocations leave active views while remaining restorable.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Activities screen → activity row → Archive {activity name}
**Documentation:** [Guide](../../docs/using/activities.md)
**Source:** [ActivityList.tsx](../../../apps/frontend/src/components/activities/ActivityList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- Selecting **Archive {name}** opens **Archive activity?** with **Archive** and **Cancel** controls.
- After confirmation, the activity leaves its active section and its allocations are hidden. The dialog states no count; after **Archive**, a notice reports the hidden allocations when there are any.
- **Cancel** closes the dialog without archiving. **Archive** archives the record.
- The archived record appears in its archived section with a **Restore** control.

## User flow

```mermaid
flowchart TD
  A["Choose Archive on the activity row"] --> C["Archive activity? confirmation"]
  C -->|Cancel| Close["Close confirmation and keep active row"]
  C -->|Archive| Send["Close confirmation and request archive"]
  Send -->|accepted| Done["Row leaves active list; see hidden allocations notice when applicable"]
  Done --> Read["Find the archived activity when the archive read is available"]
  Send -->|refused| Error["See the refusal, or see the current list after a conflict refresh"]
  Send -->|unconfirmed| Unknown["Check whether the row was archived"]
```

## Code flow

```mermaid
flowchart TD
  Entry["ActivityList opens ConfirmRemoveDialog for archive"] --> Confirm{"Confirmation action"}
  Confirm -->|Cancel| Close["Close without dispatch"]
  Confirm -->|Archive| Send["ActivityList calls deleteActivity, which checks isPlanningWriteBlocked and looks up the scoped row"]
  Send -->|Write blocked or row missing| Skip["No archive request"]
  Send -->|Write allowed and row found| Intent["Send catalogue.archive with the activity's expectedUpdatedAt"]
  Intent --> Srv["transitionLifecycle finds the row and compares the supplied timestamp before archive checks active status and sets archivedAt"]
  Srv -->|accepted receipt| Done["acceptReceipt applies the active projection; linked bookings leave active views"]
  Done --> Refresh["Revision-keyed archive queries can reload; receipt can show hidden allocation count"]
  Srv -->|refused or unconfirmed| Error["Shared planning flow reports the outcome"]
```

Only the activity row gets `archivedAt`. Its active projection hides linked bookings without removing the stored links. Restore is available from the archived activity row. The archive uses `deleteActivity` and refreshes archive reads through the revision key. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers the acknowledged, refused and unconfirmed write outcomes. [Archived records](../REFERENCE.md#archived-records) traces the role-specific archive reads.

**Code references:**

- [ActivityList](../../../apps/frontend/src/components/activities/ActivityList.tsx#L330)
- [ConfirmRemoveDialog](../../../apps/frontend/src/components/common/ConfirmRemoveDialog.tsx#L44)
- [Catalogue lifecycle writer](../../../apps/backend/app/services/planning/planning_writer_service.ts#L79)
- [Archive projection](../../../packages/shared/src/domain/lifecycle/projection.ts#L36)
- [Impact notice](../../../apps/frontend/src/lib/archiveImpactCopy.ts#L14)
- [Activity archive](../../../apps/frontend/src/store/planningActions.ts#L267)
- [Archived records](../REFERENCE.md#archived-records)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
