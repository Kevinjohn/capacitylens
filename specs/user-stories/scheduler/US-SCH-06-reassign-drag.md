# US-SCH-06 — Reassign an allocation onto another resource

As an Editor, I want to drag an allocation onto another resource so that I can reassign work on the Schedule.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Dragging an allocation to another resource reassigns it when valid.
- The gesture measures working days against the source and re-places that span using the destination calendar. A straight drop proposes the original start. A horizontal change can move or snap the start. A straight drop can be refused when the destination does not work that day. Pending and confirmed bars appear at the destination when its row and the relevant dates are visible.
- While the write is pending, the proposed bar is faded, marked busy and has pointer interaction disabled. A refusal restores the confirmed placement. A row conflict can refresh the Schedule and restore write availability without a separate warning. A 403 generally uses the shell’s refusal alert. Other surfaced errors can produce a caller notice. An accepted change can still leave an error if the follow-up read fails.

During a gesture, the store supplies the current confirmed row timestamp for the write. [Sequencing and recovery](US-SCH-21-sequence-and-confirm-schedule-changes.md) covers waiting writes and an unconfirmed reply.

## User flow

```mermaid
flowchart TD
  A["In Work mode an Editor drags a booking onto a different resource"] --> Preview["Show target row and dates when the calendar allows. Otherwise preview on the source row"]
  Preview -->|Cancel| Idle["Clear the preview"]
  Preview -->|No different resource at release| Same["Follow same-row move or click-to-edit"]
  Preview -->|release| Release["Check the final drop"]
  Release -->|preflight refused| Blocked["The proposed destination start can be refused before sending"]
  Release -->|eligible change| Pending["Show a pending bar if its destination and dates are in view"]
  Pending -->|accepted| Saved["See the reassigned booking if it is in view, and any advisory"]
  Pending -->|403 or other surfaced refusal| Error["Confirmed placement returns. The shell or action can show the refusal"]
  Pending -->|Row conflict or other ordinary 409| Conflict["Canonical refresh can restore the confirmed bar silently"]
  Pending -->|unconfirmed| Unknown["Check the Schedule to see whether the booking changed"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```

## Code flow

```mermaid
flowchart TD
  Bar["Editable Work-mode AllocationBar starts a body move"] --> Preview["previewGesture calls resolveBookingLanding for the target row and falls back to a source preview when it refuses"]
  Preview -->|cancel or lost capture| None["Clear gesture without write"]
  Preview -->|click or source-row drop| Other["Click-to-edit or same-row movement"]
  Preview -->|drag release| Hit["onCommit remeasures and passes the final target to commitPointerGesture"]
  Hit -->|Different resource| Dates["resolveBookingLanding resolves target dates and preflights the effective working day"]
  Hit -->|No different resource| Other
  Dates -->|calendar preflight fails| Notice["Show working-day drop error; no request"]
  Dates -->|accepted| Send["savePointerCommit → reassignAllocation sends allocation.reassign"]
  Send --> Pending["applyPendingVisualOverlay projects destination and dates. Model visibility still applies"]
  Send --> Commit["The planning transaction checks live access; AllocationIntentService.reassign reconciles target load and writeEntity checks the row timestamp"]
  Commit --> Verify["writeEntity checks target project binding, working day, start absence and availability bounds"]
  Verify -->|accepted receipt| Done["Show reassignment notice and any advisory"]
  Verify -->|Validation refusal| Error["Refuse the whole move. Caller can display the reason"]
  Commit -->|Access or stale row refusal| Recover["NAV-04 refusal handling. A conflict can refresh silently"]
  Commit -->|lost or invalid reply| Unknown["Canonical read can show complete reassignment; no replay"]
```

The client preflight checks the effective working day. The server also checks whether the start conflicts with personal time off or a company closure, whether scheduled dates fall within availability bounds, and whether project binding permits the assignment. The change is one transaction. An external destination carries zero hours. In Hours or Days, moving zero-hour work to a tracked resource uses the target’s scheduled hours on the new start, or eight hours when that day has no scheduled hours.

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) distinguishes a refusal, an unconfirmed write, a response discarded after a context switch and an accepted receipt whose follow-up read failed. An advisory or move notice can appear with that read error. See [planning error recovery](../navigation/US-NAV-04-persist-error-banner.md) for alert and caller-notice branches.

**Code references:**

- [AllocationBar busy state](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L369)
- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L210)
- [useDragResize.ts](../../../apps/frontend/src/hooks/useDragResize.ts#L126)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L167)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L199)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L238)
- [allocationDrag.ts](../../../apps/frontend/src/components/scheduler/allocationDrag.ts#L93)
- [gestureMath.ts](../../../apps/frontend/src/lib/gestureMath.ts#L110)
- [planningActions.ts](../../../apps/frontend/src/store/planningActions.ts#L395)
- [allocation_intent_service.ts](../../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L117)
- [domain.ts](../../../apps/backend/app/services/planning/entity_validation/domain.ts#L207)
- [pendingVisualOverlay.ts](../../../apps/frontend/src/components/scheduler/pendingVisualOverlay.ts)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L1)
