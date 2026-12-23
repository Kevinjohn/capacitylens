# US-SCH-12 — A vertical line marks today

As an Editor, I want today marked on the timeline so that I can orient myself within the visible date range.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](../../docs/using/read-the-schedule.md#change-the-weeks-on-screen)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- When today, in the company time zone, falls within the loaded timeline range, a vertical line marks it on every resource row; when day columns are shown, the date header also highlights today. Both cues can remain on the materialised timeline while scrolled outside the viewport. They are absent when today is outside the materialised range.
- The month tier sits above the day or week labels, aligned to the timeline columns. Week starts remain visibly divided, and the blue today highlight remains distinct from weekend shading.
- The toolbar groups **Prev**, **Today**, **Next** and **Weeks visible** together. At narrow widths, its title and controls wrap above the horizontally scrollable grid.
- After midnight in the company time zone, the marker moves on the next successful eligible planning read. With a selected company, the visible tab checks the session every five minutes and when the page becomes visible or the window regains focus. Session polling runs in the visible tab. An eligible session check or a live update can trigger the planning read.

## User flow

```mermaid
flowchart TD
  A["Viewer opens or pans the Schedule"] --> B{"Company Today inside the loaded timeline?"}
  A --> HEADER["Month tier labels the timeline above day or week labels; week starts stay marked"]
  A --> TOOLBAR["Toolbar keeps Prev, Today, Next and Weeks visible together; it wraps on narrow screens"]
  B -->|yes| Marks["Render row line and day-header highlight where enabled"]
  Marks -->|Pan the cues out of view| CLIP["The cues can remain on the loaded timeline off screen"]
  B -->|no| None["Show no Today marker"]
  A -->|next successful eligible read| New["Apply company Today and redraw markers for the loaded range"]
  New --> B
```

## Code flow

```mermaid
flowchart TD
  Entry["PlanningRefreshLifecycle observes company entry"] --> Read["refreshPlanning → readPlanning resolves company Today"]
  Live["Live planning updates can request a quiet read"] --> Read
  Auth["AuthProvider checks GET /api/v1/bootstrap on visibility return and window focus, plus every five minutes while a company is open"] -->|successful recheck with company| Check["revalidatePlanning checks planning phase and 30-second throttle"]
  Check -->|ready and eligible| Read
  Check -->|read error| Read
  Check -->|unsettled or throttled| Skip["Skip this revision check"]
  Read -->|full or accepted unchanged reply| Cache["Apply Today; keep existing rows for unchanged revision"]
  Read -->|failed| Failed["Expose planning read error"]
  Cache --> View["useSchedulerGridModel computes todayX for materialized range"]
  View -->|in range| Line["ResourceLane draws Today line"]
  View -->|out of range| None["No row line"]
  Cache --> Header["DateHeader highlights the matching day when the day tier renders"]
  Cache --> Month["DateHeader renders aligned month and day or week tiers with week-start divisions"]
  Chrome["SchedulerToolbarChrome groups date controls and wraps title and controls at narrow container widths"] --> Toolbar["ToolbarDateNavigation presents Prev, Today, Next and Weeks visible"]
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) traces the read, scope and retry outcomes. The five-minute interval triggers a session check. [Live planning updates](../data/US-DAT-11-sync-planning.md#code-flow) traces the event-driven read. A same-revision planning reply can advance Today without replacing rows.

**Code references:**

- [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L122)
- [fetchBootstrapAuthStatus](../../../apps/frontend/src/auth/fetchAuthStatus.ts#L59)
- [planningRefresh.ts](../../../apps/frontend/src/store/planningRefresh.ts#L8)
- [planningSessionSlice.ts](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L233)
- [planning_service.ts](../../../apps/backend/app/services/planning_service.ts#L116)
- [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts)
- [useSchedulerGridModel.ts](../../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L189)
- [DateHeader.tsx](../../../apps/frontend/src/components/scheduler/DateHeader.tsx#L179)
- [SchedulerToolbarChrome](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L53)
- [ToolbarDateNavigation](../../../apps/frontend/src/components/scheduler/ToolbarDateNavigation.tsx#L35)
- [ResourceLane.tsx](../../../apps/frontend/src/components/scheduler/ResourceLane.tsx#L167)
- [scheduler.db.spec.ts](../../../e2e/scheduler.db.spec.ts#L598)
