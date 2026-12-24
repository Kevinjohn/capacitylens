# US-SCH-07 — Reassigning onto a mismatched placeholder is rejected

As an Editor, I want a mismatched placeholder reassignment to be rejected so that work cannot drift from the placeholder’s bound project.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- A reassignment onto a placeholder bound to a different effective project is rejected. A drop that passes date preflight can briefly show a pending bar before the server refuses the reassignment.
- The allocation stays unchanged and the user sees a reason.

During a gesture, the store supplies the current confirmed row timestamp for the write. [Sequencing and recovery](US-SCH-21-sequence-and-confirm-schedule-changes.md) covers waiting writes and an unconfirmed reply.

## User flow

```mermaid
flowchart TD
  A["Drop a booking onto a placeholder bound to another project"] --> Gate{"Drop dates eligible?"}
  Gate -->|no| Preflight["See placement explanation and keep original booking"]
  Gate -->|yes| Pending["Destination bar can appear pending while checking assignment"]
  Pending -->|project mismatch refused| Refused["See the reason and return to the original booking"]
  Pending -->|unconfirmed response| Unknown["Check the Schedule for the confirmed position"]
```

## Code flow

```mermaid
flowchart TD
  Bar["Editable Work-mode allocation moves toward a placeholder row"] --> Preview["previewGesture calls resolveBookingLanding for the target row"]
  Preview -->|cancel| None["Clear gesture"]
  Preview --> Release["onCommit refreshes lane hit and calls commitPointerGesture, which uses the same resolveBookingLanding check"]
  Release -->|different row, calendar rejected| Notice["Show drop error; no request"]
  Release -->|different row, calendar accepted| Send["savePointerCommit → reassignAllocation sends allocation.reassign"]
  Release -->|no different target| Other["Same-row branch"]
  Send --> Pending["applyPendingVisualOverlay draws the proposed destination while pending"]
  Send --> Commit["The planning transaction checks live write access. The reassignment handler resolves target and load, then calls writeEntity with the row timestamp"]
  Commit -->|Access or stale row refusal| Error["Shared planning flow owns refusal and refresh"]
  Commit -->|Prepare the candidate and validate entity rules| REFS["assertAllocationRefs checks the placeholder against the effective project"]
  REFS -->|effective project mismatch| Refuse["Refuse reassignment; preserve original dates and resource"]
  REFS -->|Binding allowed| FURTHER["Check placement bounds, then start-day and absence rules before writing, as in SCH-06"]
  Commit -->|lost or invalid reply| Unknown["Canonical read; no fallback date write"]
```

The effective project can come from a Project-specific activity or the allocation’s attribution to an All-projects activity. A stale refusal refreshes the cache. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) traces the overlay and response outcomes. [US-SCH-06](US-SCH-06-reassign-drag.md) traces a valid reassignment.

**Code references:**

- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L167)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L199)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L238)
- [allocationDrag.ts](../../../apps/frontend/src/components/scheduler/allocationDrag.ts#L93)
- [planningActions.ts](../../../apps/frontend/src/store/planningActions.ts#L408)
- [allocation_intent_service.ts](../../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L117)
- [refs.ts](../../../apps/backend/app/services/planning/assertions/refs.ts#L374)
- [useAllocationGesture.ts](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L1)
