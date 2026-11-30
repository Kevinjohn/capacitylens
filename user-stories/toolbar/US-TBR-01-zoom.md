# US-TBR-01 — Zoom the timeline (1/2/4/6/8 weeks)

As a company member, I want to choose how many weeks are visible so that I can trade timeline detail for a broader view.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [SchedulerToolbar.tsx](../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- The selector offers **1 week**, **2 weeks**, **4 weeks**, **6 weeks** and **8 weeks**. The default is **2 weeks** and the accessible name includes the current span, for example **Weeks visible, 2 weeks**.
- Choosing a span changes local timeline geometry and visible utilisation. The in-memory zoom stays selected when **Today** or palette **Go to date** recentres the Schedule.

## User flow

```mermaid
flowchart TD
  A["Viewer chooses 1, 2, 4, 6 or 8 weeks in Weeks visible"]
  B["The visible timeline rescales to that horizon"]
  A --> B
  B --> C["The selected horizon stays visible while the schedule is reviewed"]
```

## Code flow

```mermaid
flowchart TD
  A["ToolbarDateNavigation Select emits zoom"] --> B["SchedulerToolbar passes setZoom"]
  B --> C["schedulerSlice.setZoom updates local UI state"]
  C --> D["useSchedulerViewport recalculates timeline geometry"]
  D --> E["useViewportAlignment re-anchors and SchedulerGrid renders the selected span"]
  E --> U["applyVisibleUtilisation projects confirmed capacity into the new visible window"]
```

**Code references:** [ToolbarDateNavigation.tsx:58](../../apps/frontend/src/components/scheduler/ToolbarDateNavigation.tsx#L58) · [useSchedulerViewport.ts:148](../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts#L148) · [useSchedulerGridModel.ts:124](../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L124) · [ToolbarDateNavigation.tsx](../../apps/frontend/src/components/scheduler/ToolbarDateNavigation.tsx), [SchedulerToolbar.tsx](../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx), [schedulerSlice.ts](../../apps/frontend/src/store/slices/schedulerSlice.ts), [useSchedulerViewport.ts](../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts), [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)
