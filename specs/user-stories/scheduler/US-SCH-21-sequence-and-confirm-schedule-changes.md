# US-SCH-21 — Sequence and confirm Schedule changes

As an Editor, I want to keep changing other bookings while a Schedule change saves and check the confirmed result when a reply is lost, so that I can resume planning without accidentally applying the same change twice.

**Status:** Current

**Access:** Editor, Admin or Owner with planning write access.

**Entry:** Schedule → change a booking → change another available booking while the first save is pending.

**Documentation:** [Schedule work](../../docs/using/schedule-work.md)

**Source:** [Planning cache](../../../apps/frontend/src/data/planning/planningCache.ts)

**Coverage:** [Queue cases](../../../apps/frontend/src/data/planning/planningCache.queue.test.ts) · [Unconfirmed saves](../../../e2e/resilience.db.spec.ts#L48)

## Acceptance criteria

- Eligible changes to other bookings can be queued while a save is in progress. Proposed allocation changes that support a pending overlay appear while waiting. A pending bar blocks further pointer interaction with that bar.
- A stale conflict stops waiting writes and refreshes the Schedule. An unconfirmed save also stops waiting writes and re-reads confirmed planning. The save may already have taken effect. Check the refreshed Schedule before making another change.
- A write with no confirmed receipt never adds a new Undo step. Once a usable confirmed view returns, an editor can deliberately submit another change.

## User flow

```mermaid
flowchart TD
  First["Change a booking"] --> Second["Change another available booking while the first saves"]
  Second --> Wait["See proposed placements where the Schedule supports a pending display"]
  Wait -->|Writes proceed| Rows["See the confirmed bookings"]
  Wait -->|Stale conflict or unconfirmed save| Read["Wait for the Schedule to refresh"]
  Read -->|Read succeeds| Inspect["Check which changes took effect before submitting again"]
  Read -->|Read fails| Recovery["Use the planning refresh recovery"]
```

## Code flow

```mermaid
flowchart TD
  Move["An allocation gesture submits through the planning store"] --> Cache["planningSessionSlice.send calls planningCache.execute"]
  Cache -->|Attempt already active| Enqueue["Queue the intent and publish it in the writing phase"]
  Enqueue --> Overlay["applyPendingVisualOverlay projects supported waiting and active intents"]
  Cache -->|No active attempt| Start["runAttempt dispatches the current write"]
  Start -->|Receipt accepted| Adv["Reconcile rows and chain matching queued row timestamps"]
  Adv --> Drain["drainWriteQueue starts the next eligible intent"]
  Drain --> Start
  Start -->|Stale conflict or unconfirmed response| Stop["settleFailure rejects queued intents and re-reads planning"]
  Stop --> Read["Publish confirmed rows or leave the read error for recovery"]
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) owns authorization, acknowledgement and read recovery. [Undo and Redo](../toolbar/US-TBR-06-undo-redo-buttons.md) owns history for acknowledged writes.

**Code references:** [Schedule gestures](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts) · [Allocation actions](../../../apps/frontend/src/store/planningActions.ts#L383) · [Planning sender](../../../apps/frontend/src/store/slices/planningSessionSlice.ts) · [Planning queue](../../../apps/frontend/src/data/planning/planningCache.ts#L617) · [Pending visual overlay](../../../apps/frontend/src/components/scheduler/pendingVisualOverlay.ts)
