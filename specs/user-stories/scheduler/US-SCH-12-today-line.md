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
