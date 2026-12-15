# US-SCH-08 — Overlapping allocations stack into separate lanes

As an Editor, I want overlapping allocations to appear in separate lanes so that each booking remains visible.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](../../docs/using/read-the-schedule.md#read-a-booking-bar)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Booking dates are inclusive. Allocations on the same resource that share an end or start date occupy separate lanes. Bookings on separate dates can share a lane.
- Row height follows the bookings in view. Work entirely off screen does not add lanes. A partially visible final date is included in lane packing to keep its bars separate.

## User flow

```mermaid
flowchart TD
  A["Viewer opens a date range with bookings"] --> B{"Do two booking spans overlap?"}
  B -->|yes| C["Place the bars in separate lanes"]
  B -->|no| D["Bars can share a lane"]
```

## Code flow

```mermaid
flowchart TD
  Overlay["applyPendingVisualOverlay can supply a provisional or pending bar"] --> Range
  View["useSchedulerGridModel derives visible dates from zoom and scroll"] --> Range["projectVisibleLanes selects the packing end first"]
  Range -->|partial next column| Extend["Include that day in packing range"]
  Range -->|aligned| Subset["Select bars overlapping the packing range"]
  Extend --> Subset
  Subset --> Pack["packLanes sorts and packs the subset"]
  Pack -->|overlap, including equal endpoint| Stack["Assign another lane"]
  Pack -->|no overlap| Reuse["Reuse lane"]
  Stack --> Height["resolveRowHeightForLanes and resolveLaneTop set layout"]
  Reuse --> Height
  Height --> All["Map packed lane tops back onto all materialised bars"]
  All --> Render["SchedulerGridRow renders the resulting height and bars"]
```

The lane packer uses the drawn bars, including any pending visual overlay. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) traces which allocation intents change that layer. Capacity uses confirmed rows.

**Code references:**

- [pendingVisualOverlay.ts](../../../apps/frontend/src/components/scheduler/pendingVisualOverlay.ts#L132)
- [useSchedulerGridModel.ts](../../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L199)
- [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L62)
- [lanePacking.ts](../../../apps/frontend/src/lib/lanePacking.ts#L41)
- [SchedulerGridRow.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L183)
- [schedulerModel.visibleLanes.test.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.visibleLanes.test.ts#L1)
