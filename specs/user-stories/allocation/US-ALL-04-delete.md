# US-ALL-04 — Delete an allocation

As an Editor, I want to delete an allocation that is no longer needed so that the Schedule stays current, with undo if I delete it by mistake.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`) → Work mode → work bar → Edit allocation → Delete

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx)

## Acceptance criteria

- In the Edit allocation dialog, **Delete** opens **Delete allocation?** with **Delete** and **Cancel**.
- For an allocation in a repeating series it opens **Delete repeated allocation?** with **Delete this occurrence** and **Cancel**. The same confirmation also offers the separate action [Delete this and future occurrences](US-ALL-12-delete-future-occurrences.md).
- **Cancel** keeps the allocation. A confirmed deletion removes only the selected allocation. Use **Undo** or ⌘Z / Ctrl+Z while the deletion is eligible for Undo.

## User flow

```mermaid
flowchart TD
  A["Open an allocation and choose Delete"] --> Confirm["Review the ordinary or repeated booking confirmation"]
  Confirm -->|Cancel| Keep["Keep the saved booking"]
  Confirm -->|Delete or Delete this occurrence| Pending["Confirmation closes; affected bars can look pending"]
  Pending -->|row disappeared| Missing["No deletion request is sent"]
  Pending -->|accepted| Gone["The booking leaves the Schedule; Undo if available"]
  Pending -->|refused| Error["See the error in the edit form"]
  Pending -->|unconfirmed| Unknown["Check whether the booking is still present before trying again"]
  Gone -->|follow-up read fails| Refresh["Read error remains until a successful refresh"]
```

## Code flow

```mermaid
flowchart TD
  Edit["AllocationFooter renders Delete for a writable allocation"] -->|ordinary| One["ConfirmDialog"]
  Edit -->|series| Series["RepeatedAllocationDeleteDialog"]
  One -->|Cancel| Edit
  Series -->|Cancel| Edit
  One -->|Delete| Close["deleteSelectedAllocation closes confirmation"]
  Series -->|Delete this occurrence| Close
  Series -->|Delete this and future occurrences| TAIL["Follow the separate series deletion action"]
  Close --> Check["deleteAllocation resolves current row"]
  Check -->|missing or viewer| Noop["No request"]
  Check -->|writable current row| Send["Send allocation.delete for one ID"]
  Send --> Pending["applyPendingVisualOverlay marks the selected bars pending until confirmed rows change"]
  Send --> Commit["commit authorizes and checks revision; executePlanningIntent soft-deletes a restoration group"]
  Commit -->|committed receipt| Gone["Reconcile removals; useAllocationDialogInputs closes when row disappears"]
  Commit -->|refused| Err["Underlying edit dialog reports failure; stale revision refreshes"]
  Commit -->|lost or invalid reply| Unknown["Canonical refetch can already omit the row; no replay"]
```

The transaction records the selected allocation in a restorable deletion group. [Undo and Redo](../toolbar/US-TBR-06-undo-redo-buttons.md) covers eligible recovery. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers confirmed removals, refresh failures and uncertain responses.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [AllocationFooter.tsx](../../../apps/frontend/src/components/scheduler/AllocationFooter.tsx#L19)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L256)
- [allocationSlice.ts](../../../apps/frontend/src/store/slices/allocationSlice.ts#L164)
- [allocation_intent_service.ts](../../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L157)
- [useAllocationDialogState.ts](../../../apps/frontend/src/components/scheduler/useAllocationDialogState.ts#L127)
- [restoration_allocations.spec.ts](../../../apps/backend/tests/functional/planning/restoration_allocations.spec.ts#L78)
