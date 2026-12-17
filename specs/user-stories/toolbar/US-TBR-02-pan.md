# US-TBR-02 — Pan a week back / forward

As a company member, I want to pan one week backward or forward so that I can move through the schedule in manageable steps.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [Change the weeks on screen](../../docs/using/read-the-schedule.md#change-the-weeks-on-screen)

**Source:** [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- **Prev** ("Back one week") and **Next** ("Forward one week") move the schedule window by seven days, after which the view re-anchors to the configured week start.
- The icon-only controls are named **Prev** and **Next** for assistive technology. Visible-window utilisation updates from loaded data with no new planning request from the pan.

## User flow

```mermaid
flowchart TD
  A["Viewer selects Prev or Next"]
  B["The timeline moves one week"]
  C["The left edge aligns with the configured week start"]
  A --> B
  B --> C
```

## Code flow

```mermaid
flowchart TD
  Nav["ToolbarDateNavigation Prev or Next invokes panDays with minus or plus seven"] --> Origin["schedulerSlice changes ui.originDate"]
  Origin --> View["useViewportAlignment reads the old left edge and re-anchors changed geometry to the configured week start"]
  View --> Window["useSchedulerGridModel resolves the new visible dates from viewport geometry"]
  Window --> Cues["applyVisibleUtilisation sums existing confirmed planning capacity over those dates"]
```

Prev and Next are available to Schedule readers. The action only changes the timeline origin. The planning refresh subscriber reacts to active-company changes, so panning sends no request.

**Code references:** [resolveWeekStartSnapTarget.ts:59](../../../apps/frontend/src/components/scheduler/resolveWeekStartSnapTarget.ts#L59) · [useSchedulerGridModel.ts:196](../../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L196)

- [ToolbarDateNavigation.tsx](../../../apps/frontend/src/components/scheduler/ToolbarDateNavigation.tsx#L35)
- [schedulerSlice.ts](../../../apps/frontend/src/store/slices/schedulerSlice.ts#L146)
- [useSchedulerViewport.ts](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts#L176)
- [planningRefresh.ts](../../../apps/frontend/src/store/planningRefresh.ts#L9)
- [schedulerRowModel.ts](../../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L120)
