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
