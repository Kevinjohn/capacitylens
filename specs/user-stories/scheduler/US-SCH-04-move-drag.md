# US-SCH-04 — Move an allocation by dragging its body

As an Editor, I want to drag an allocation along its lane so that I can change its dates without changing its assignee.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Dragging an allocation body moves it by whole days on the same resource. Unless Ignore working days is set, a moved start that falls on a non-working day moves on to the next working day in the drag direction, and a booking with measurable working-day duration keeps that duration. With Ignore working days or no measurable source workdays, the move keeps the literal calendar length.
- The resulting bar shows the updated dates.
- While the write is pending, the proposed bar is faded, marked busy and has pointer interaction disabled. A refusal restores the confirmed placement. A row conflict can refresh the Schedule and restore write availability without a separate warning. A 403 generally uses the shell’s refusal alert. Other surfaced errors can produce a caller notice. An accepted change can still leave an error if the follow-up read fails.

During a gesture, the store supplies the current confirmed row timestamp for the write. [Sequencing and recovery](US-SCH-21-sequence-and-confirm-schedule-changes.md) covers waiting writes and an unconfirmed reply.

## User flow

```mermaid
flowchart TD
  A["In Work mode an Editor drags a booking body along the same row"] --> Preview["The preview shows the proposed dates"]
  Preview -->|Cancel| Idle["Clear the preview"]
  Preview -->|Release below drag threshold| Edit["Open Edit allocation"]
  Preview -->|release| Release["Check the final drop"]
  Release -->|No change| Idle
  Release -->|Same row, or no different target and a horizontal change| Pending["Proposed dates are shown on the pending bar"]
  Pending -->|accepted| Saved["See moved booking and any advisory"]
  Pending -->|403 or other surfaced refusal| Error["Confirmed placement returns. The shell or action can show the refusal"]
  Pending -->|Row conflict or other ordinary 409| Conflict["Canonical refresh can restore the confirmed bar silently"]
  Pending -->|unconfirmed| Unknown["Check the Schedule to see whether the booking changed"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```

## Code flow

```mermaid
flowchart TD
  Bar["Editable Work-mode AllocationBar arms useDragResize on its body"] --> Gesture["useAllocationGesture previews the move"]
  Gesture -->|release below drag threshold| Edit["onEdit opens allocation dialog"]
  Gesture -->|Escape, pointer cancel or lost capture| Cancel["Clear preview and release gesture"]
  Gesture -->|drag release| Hit["onCommit remeasures lanes and passes the fresh hit to commitPointerGesture"]
  Hit -->|same row or no other hit and zero delta| Cancel
  Hit -->|different resource| Reassign["Follow allocation.reassign path"]
  Hit -->|No different target and nonzero horizontal delta| Dates["resolveBookingLanding moves whole-day span and preserves load"]
  Dates --> Diff["savePointerCommit calls updateAllocation, which checks for a change before sending"]
  Diff -->|unchanged| Cancel
  Diff -->|changes| Intent["sendPlanningIntent sends allocation.update"]
  Intent --> Pending["applyPendingVisualOverlay draws the proposed dates"]
  Intent --> Commit["The planning transaction checks live access and the row timestamp before writing dates"]
  Commit -->|accepted receipt| Done["Show move notice and any receipt advisory"]
  Commit -->|Refused| Error["Apply NAV-04 refusal handling. Conflict triggers a canonical read and suppresses the caller toast"]
  Commit -->|lost or invalid reply| Unknown["Canonical read can show saved position; no replay"]
```

The slide math uses literal calendar movement for Ignore working days or zero measured duration. The same-row branch keeps the assignee and its existing placement exceptions. [US-SCH-06](US-SCH-06-reassign-drag.md) owns the cross-row branch.

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) distinguishes a refusal, an unconfirmed write, a response discarded after a context switch and an accepted receipt whose follow-up read failed. An advisory or move notice can appear with that read error. See [planning error recovery](../navigation/US-NAV-04-persist-error-banner.md) for alert and caller-notice branches.

**Code references:**

- [AllocationBar busy state](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L369)
- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L210)
- [useDragResize.ts](../../../apps/frontend/src/hooks/useDragResize.ts#L99)
- [useDragResize.ts](../../../apps/frontend/src/hooks/useDragResize.ts#L126)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L199)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L238)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L373)
- [allocationDrag.ts](../../../apps/frontend/src/components/scheduler/allocationDrag.ts#L93)
- [gestureMath.ts](../../../apps/frontend/src/lib/gestureMath.ts#L110)
- [planningActions.ts](../../../apps/frontend/src/store/planningActions.ts#L385)
- [allocation_intent_service.ts](../../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L101)
- [pendingVisualOverlay.ts](../../../apps/frontend/src/components/scheduler/pendingVisualOverlay.ts)
