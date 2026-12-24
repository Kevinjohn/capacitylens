# US-TBR-01 — Zoom the timeline (1/2/4/6/8 weeks)

As a company member, I want to choose how many weeks are visible so that I can trade timeline detail for a broader view.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [Change the weeks on screen](../../docs/using/read-the-schedule.md#change-the-weeks-on-screen)

**Source:** [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- The selector offers **1 week**, **2 weeks**, **4 weeks**, **6 weeks** and **8 weeks**. The default is **2 weeks** and closing the dropdown without selecting keeps the current span. The accessible name includes the current span, for example **Weeks visible, 2 weeks**.
- Choosing a span changes zoom and the utilisation sample. Timeline columns are at least 8 px wide, so on a narrow screen fewer dates can fit than the selected window. The in-memory zoom stays selected when **Today** or palette **Go to date** recentres the Schedule.

## User flow

```mermaid
flowchart TD
  A["Viewer chooses 1, 2, 4, 6 or 8 weeks in Weeks visible"]
  B["The timeline rescales subject to the minimum day width"]
  A -->|Select a span| B
  A -->|Close without selection| KEEP["Keep the current span"]
  B --> C["Utilisation uses the selected weeks even if fewer days fit"]
```
