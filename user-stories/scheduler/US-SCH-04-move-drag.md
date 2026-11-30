# US-SCH-04 — Move an allocation by dragging its body

As an Editor, I want to drag an allocation along its lane so that I can change its dates without changing its assignee.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Dragging an allocation body moves it by whole days on the same resource. Unless Ignore working days is set, a moved start that falls on a non-working day moves on to the next working day in the drag direction, and the allocation keeps its working-day length.
- The resulting bar shows the updated dates.
- While the write is pending, the proposed bar is faded, marked busy and has pointer interaction disabled. A refusal returns it to the confirmed position. An accepted change can still leave an error if the follow-up read fails.

## User flow

```mermaid
flowchart TD
  A["In Work mode an Editor drags a booking body along the same row"] --> Preview["The preview shows the proposed dates"]
  Preview -->|Cancel or release without a change| Idle["Clear the preview; no change"]
  Preview -->|release| Release["Check the final drop"]
  Release -->|eligible change| Pending["Proposed dates are shown on the pending bar"]
  Pending -->|accepted| Saved["See moved booking and any advisory"]
  Pending -->|refused| Error["Show refusal; confirmed bar returns"]
  Pending -->|unconfirmed| Unknown["Check the Schedule to see whether the booking changed"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```

## Code flow

```mermaid
flowchart TD
  Bar["Editable Work-mode AllocationBar arms useDragResize on its body"] --> Gesture["useAllocationGesture previews the move"]
  Gesture -->|release below drag threshold| Edit["onEdit opens allocation dialog"]
  Gesture -->|Escape, pointer cancel or lost capture| Cancel["Clear preview and release gesture"]
  Gesture -->|drag release| Hit["commitPointerGesture repeats hit test"]
  Hit -->|same row or no other hit and zero delta| Cancel
  Hit -->|different resource| Reassign["Follow allocation.reassign path"]
  Hit -->|same-row move| Dates["resolveGestureResult moves whole-day span and preserves load"]
  Dates --> Diff["savePointerCommit → updateAllocation"]
  Diff -->|unchanged| Cancel
  Diff -->|changes| Intent["sendPlanningIntent sends allocation.update"]
  Intent --> Pending["applyPendingVisualOverlay draws the proposed dates"]
  Intent --> Commit["commit checks live access and revision; allocation.update writes dates"]
  Commit -->|accepted receipt| Done["Show move notice and any receipt advisory"]
  Commit -->|refused| Error["Show refusal; stale revision can trigger canonical read"]
  Commit -->|lost or invalid reply| Unknown["Canonical read can show saved position; no replay"]
```

The slide math uses literal calendar movement for Ignore working days or zero measured duration. The same-row branch keeps the assignee and its existing placement exceptions. [US-SCH-06](US-SCH-06-reassign-drag.md) owns the cross-row branch.

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) distinguishes a refusal, an unconfirmed write, a response discarded after a context switch and an accepted receipt whose follow-up read failed. An advisory or move notice can appear with that read error.

**Code references:**

- [AllocationBar busy state](../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L369)
- [AllocationBar.tsx](../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L210)
- [useDragResize.ts](../../apps/frontend/src/hooks/useDragResize.ts#L99)
- [useDragResize.ts](../../apps/frontend/src/hooks/useDragResize.ts#L126)
- [useAllocationGesture.ts](../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L262)
- [useAllocationGesture.ts](../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L302)
- [useAllocationGesture.ts](../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L451)
- [allocationDrag.ts](../../apps/frontend/src/components/scheduler/allocationDrag.ts#L40)
- [gestureMath.ts](../../apps/frontend/src/lib/gestureMath.ts#L110)
- [allocationSlice.ts](../../apps/frontend/src/store/slices/allocationSlice.ts#L138)
- [allocation_intent_service.ts](../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L74)
- [pendingVisualOverlay.ts](../../apps/frontend/src/components/scheduler/pendingVisualOverlay.ts)
