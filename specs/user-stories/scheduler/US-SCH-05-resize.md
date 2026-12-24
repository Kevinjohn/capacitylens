# US-SCH-05 — Resize an allocation with its grip handles

As an Editor, I want to resize an allocation by its edge so that I can change its date range directly on the Schedule.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Dragging either edge changes the allocation date range by whole days. Unless Ignore working days is set, an edge dropped on a non-working day moves on to the next working day in the drag direction.
- The dragged edge cannot cross the opposite edge. When snapping is needed after an over-drag, it uses an eligible working day within the original range. A resource with no effective working day can block the resize before date calculation unless the override applies. The server checks changed placement against personal availability on the scheduled dates.
- While the write is pending, the proposed bar is faded, marked busy and has pointer interaction disabled. A refusal restores the confirmed placement. A row conflict can refresh the Schedule and restore write availability without a separate warning. A 403 generally uses the shell’s refusal alert. Other surfaced errors can produce a caller notice. An accepted change can still leave an error if the follow-up read fails.

During a gesture, the store supplies the current confirmed row timestamp for the write. [Sequencing and recovery](US-SCH-21-sequence-and-confirm-schedule-changes.md) covers waiting writes and an unconfirmed reply.

## User flow

```mermaid
flowchart TD
  A["In Work mode an Editor drags an allocation edge"] --> Preview["The preview shows the proposed span"]
  Preview -->|Cancel or unchanged placement| Idle["Clear the preview"]
  Preview -->|Release below drag threshold| Edit["Open Edit allocation"]
  Preview -->|release| Release["Check the final drop"]
  Release -->|preflight refused| Blocked["An ineffective week without override can block the resize"]
  Release -->|eligible change| Pending["Proposed dates and any changed hours are shown on the pending bar"]
  Pending -->|accepted| Saved["See the resized booking, Allocation moved and any cap warning"]
  Pending -->|403 or other surfaced refusal| Error["Confirmed placement returns. The shell or action can show the refusal"]
  Pending -->|Row conflict or other ordinary 409| Conflict["Canonical refresh can restore the confirmed bar silently"]
  Pending -->|unconfirmed| Unknown["Check the Schedule to see whether the booking changed"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```

## Code flow

```mermaid
flowchart TD
  Bar["Editable Work-mode AllocationBar grip arms useDragResize"] --> Gesture["Preview resize-start or resize-end on source row"]
  Gesture -->|below drag threshold| Edit["Click activation can open edit"]
  Gesture -->|Escape, pointer cancel or lost capture| Cancel["Clear preview; no request"]
  Gesture -->|release| Guard["commitPointerGesture calls resolveBookingLanding, which stops zero delta and checks effective days"]
  Guard -->|unchanged| Cancel
  Guard -->|no effective days without override| Notice["Show error; no request"]
  Guard -->|valid| Dates["resolveBookingLanding clamps the dragged edge and derives Days-mode load"]
  Dates --> Diff["savePointerCommit → updateAllocation"]
  Diff -->|no diff| Cancel
  Diff -->|changes| Intent["sendPlanningIntent sends allocation.update"]
  Intent --> Pending["applyPendingVisualOverlay draws the proposed range and load"]
  Intent --> Commit["Check live access and the row timestamp. Validate scheduled dates against availability before writing changed dates or load"]
  Commit -->|accepted receipt| Done["Show Allocation moved with any receipt advisory and cap warning"]
  Commit -->|Refused| Error["Apply NAV-04 refusal handling. Conflict refresh can be silent"]
  Commit -->|lost or invalid reply| Unknown["Canonical read can show saved span"]
```

The grip keeps the source row. Hours mode preserves daily load. A measured Days-mode resize can cap the derived load at 24 hours per day and show a warning after a usable receipt.

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) distinguishes a refusal, an unconfirmed write, a response discarded after a context switch and an accepted receipt whose follow-up read failed. An advisory or move notice can appear with that read error. See [planning error recovery](../navigation/US-NAV-04-persist-error-banner.md) for alert and caller-notice branches.

**Code references:**

- [AllocationBar busy state](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L369)
- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L210)
- [useDragResize.ts](../../../apps/frontend/src/hooks/useDragResize.ts#L70)
- [useDragResize.ts](../../../apps/frontend/src/hooks/useDragResize.ts#L126)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L69)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L199)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L238)
- [allocationDrag.ts](../../../apps/frontend/src/components/scheduler/allocationDrag.ts#L55)
- [allocationDrag.ts](../../../apps/frontend/src/components/scheduler/allocationDrag.ts#L93)
- [gestureMath.ts](../../../apps/frontend/src/lib/gestureMath.ts#L81)
- [allocation_intent_service.ts](../../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L101)
- [pendingVisualOverlay.ts](../../../apps/frontend/src/components/scheduler/pendingVisualOverlay.ts)
- [scheduler.db.spec.ts](../../../e2e/scheduler.db.spec.ts#L272)
