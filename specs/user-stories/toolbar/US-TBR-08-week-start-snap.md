# US-TBR-08 — Navigation re-anchors the left edge to the week start

As a company member, I want navigation to align the Schedule with the configured week start so that week boundaries stay consistent.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [Change the weeks on screen](../../docs/using/read-the-schedule.md#change-the-weeks-on-screen)

**Source:** [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx); [useSchedulerViewport.ts](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts)

**Coverage:** [Week snapping](../../../e2e/snap-week.db.spec.ts); [resize during a pending snap](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.test.tsx)

## Acceptance criteria

- **Weeks visible**, **Prev**, **Next**, **Today** and the palette’s date actions align to the configured week start.
- When the viewport switches between day and week columns, the original visible week stays in view, including when returning to the wider layout. A snap still waiting when the timeline width changes is dropped, so resizing the window cannot move the left edge back a week.
- Free horizontal scroll snaps backward to its left-edge week start within the available timeline after 120 ms idle. Already-aligned positions remain in place. Allocation dragging skips scheduling a free-scroll snap and can discard a timer that expires during the drag. Drag release resamples the scroll position. The left edge can stay unsnapped until another eligible horizontal scroll.

## User flow

```mermaid
flowchart TD
  A["Viewer scrolls freely or uses date navigation"]
  B["Free scroll settles: left edge aligns to company week start"]
  C["Week span, Prev, Next, Today and palette date actions also align"]
  A --> B
  A -->|Window resized| R["The week at the left edge stays in view"]
  A -->|Dragging| N["Dragging can leave the left edge unsnapped until another eligible scroll"]
  A --> C
```
