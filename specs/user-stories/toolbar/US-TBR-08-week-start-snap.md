# US-TBR-08 — Navigation re-anchors the left edge to the week start

As a company member, I want navigation to align the Schedule with the configured week start so that week boundaries stay consistent.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [Change the weeks on screen](../../docs/using/read-the-schedule.md#change-the-weeks-on-screen)

**Source:** [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- **Weeks visible**, **Prev**, **Next**, **Today** and the palette’s date actions align to the configured week start.
- When the viewport switches between day and week columns, the original visible week stays in view, including when returning to the wider layout.
- Free horizontal scroll snaps backward to its left-edge week start within the available timeline after 120 ms idle. Already-aligned positions remain in place. Allocation dragging skips scheduling a free-scroll snap and can discard a timer that expires during the drag. Drag release resamples the scroll position. The left edge can stay unsnapped until another eligible horizontal scroll.

## User flow

```mermaid
flowchart TD
  A["Viewer scrolls freely or uses date navigation"]
  B["Free scroll settles: left edge aligns to company week start"]
  C["Week span, Prev, Next, Today and palette date actions also align"]
  A --> B
  A -->|Dragging| N["Dragging can leave the left edge unsnapped until another eligible scroll"]
  A --> C
```

## Code flow

```mermaid
flowchart TD
  Pan["Prev, Next or zoom updates navigation state"] --> Align["useViewportAlignment uses configured week start when navigation changes geometry"]
  Today["goToToday or goToDate sets company-week focus and recenter token"] --> Center["Recenter effect aligns to focus even when date matches"]
  Scroll["useViewportScrolling observes horizontal scroll"] --> Idle["Sample left-edge date; schedule 120 ms idle snap"]
  Scroll -->|snap disabled, dragging or no horizontal change| None["No free-scroll snap"]
  End["Drag ends"] --> Sample["Resample scroll state. Another eligible horizontal scroll can schedule a snap"]
  Idle -->|geometry or week settings change; drag still active at expiry| None
  Idle --> Target["resolveWeekStartSnapTarget floors to left-edge week and clamps to available timeline"]
  Target -->|already at boundary or no target| None
  Target -->|offset differs| Snap["setScrollLeft aligns to available boundary"]
  Snap --> SYNC["Scroll sampling and useSettledScrollState resynchronize left edge and visible-window summaries"]
```

Free-scroll snapping defaults on and has an internal test override. Programmatic alignment runs independently.

**Code references:**

- [schedulerSlice.ts](../../../apps/frontend/src/store/slices/schedulerSlice.ts#L150)
- [useSchedulerViewport.ts](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts#L154)
- [useSchedulerViewport.ts](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts#L203)
- [useSchedulerViewport.ts](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts#L275)
- [resolveWeekStartSnapTarget.ts](../../../apps/frontend/src/components/scheduler/resolveWeekStartSnapTarget.ts#L21)
- [Runtime snap preference](../../../apps/frontend/src/store/slices/runtimeSlice.ts#L78) and [test-only storage override](../../../apps/frontend/src/lib/displayPrefs.ts#L218)
- [schedulerConfig.ts](../../../apps/frontend/src/lib/schedulerConfig.ts#L33)
- [useSchedulerGridModel.ts](../../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L167)
- [useSchedulerViewport.test.tsx](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.test.tsx#L247)
