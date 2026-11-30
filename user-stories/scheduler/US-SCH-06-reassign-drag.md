# US-SCH-06 — Reassign an allocation onto another resource

As an Editor, I want to drag an allocation onto another resource so that I can reassign work on the Schedule.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Dragging an allocation to another resource reassigns it when valid.
- The bar appears on the destination resource row.
- While the write is pending, the proposed bar is faded, marked busy and has pointer interaction disabled. A refusal returns it to the confirmed position. An accepted change can still leave an error if the follow-up read fails.

## User flow

```mermaid
flowchart TD
  A["In Work mode an Editor drags a booking onto a different resource"] --> Preview["The preview shows the proposed row and dates"]
  Preview -->|Cancel or release without another destination| Idle["Clear the preview; no reassignment"]
  Preview -->|release| Release["Check the final drop"]
  Release -->|preflight refused| Blocked["The proposed destination start can be refused before sending"]
  Release -->|eligible change| Pending["Proposed row and dates are shown on the pending bar"]
  Pending -->|accepted| Saved["See reassigned booking and any advisory"]
  Pending -->|refused| Error["Show refusal; confirmed bar returns"]
  Pending -->|unconfirmed| Unknown["Check the Schedule to see whether the booking changed"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```

## Code flow

```mermaid
flowchart TD
  Bar["Editable Work-mode AllocationBar starts a body move"] --> Preview["previewGesture tests destination lane and provides a visual preview"]
  Preview -->|cancel or lost capture| None["Clear gesture without write"]
  Preview -->|click or source-row drop| Other["Click-to-edit or same-row movement"]
  Preview -->|different resource at final hit test| Dates["commitPointerGesture resolves proposed dates for target calendar"]
  Dates -->|calendar preflight fails| Notice["Show working-day drop error; no request"]
  Dates -->|accepted| Send["savePointerCommit → reassignAllocation sends allocation.reassign"]
  Send --> Pending["applyPendingVisualOverlay draws the proposed destination and dates"]
  Send --> Commit["commit checks live access and revision; executePlanningIntent reconciles target load"]
  Commit --> Verify["writeEntity checks target assignment, working day and availability"]
  Verify -->|accepted receipt| Done["Show reassignment notice and any advisory"]
  Commit -->|known refusal| Error["Show refusal; no horizontal-only fallback"]
  Commit -->|lost or invalid reply| Unknown["Canonical read can show complete reassignment; no replay"]
```

A zero-column drop can still reassign. It offers the original start and re-places the measured source duration against the target calendar before the drop check.

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) distinguishes a refusal, an unconfirmed write, a response discarded after a context switch and an accepted receipt whose follow-up read failed. An advisory or move notice can appear with that read error.

**Code references:**

- [AllocationBar busy state](../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L369)
- [AllocationBar.tsx](../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L210)
- [useDragResize.ts](../../apps/frontend/src/hooks/useDragResize.ts#L126)
- [useAllocationGesture.ts](../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L189)
- [useAllocationGesture.ts](../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L262)
- [useAllocationGesture.ts](../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L302)
- [gestureMath.ts](../../apps/frontend/src/lib/gestureMath.ts#L110)
- [allocationSlice.ts](../../apps/frontend/src/store/slices/allocationSlice.ts#L154)
- [allocation_intent_service.ts](../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L89)
- [domain.ts](../../apps/backend/app/services/planning/entity_validation/domain.ts#L206)
- [pendingVisualOverlay.ts](../../apps/frontend/src/components/scheduler/pendingVisualOverlay.ts)
- [AllocationBar.pointerDrag.interaction.test.tsx](../../apps/frontend/src/components/scheduler/AllocationBar.pointerDrag.interaction.test.tsx#L202)
