# US-TBR-03 — Re-centre on Today

As a company member, I want Today to recentre the timeline so that I can return to the current planning period.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [Change the weeks on screen](../../docs/using/read-the-schedule.md#change-the-weeks-on-screen)

**Source:** [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- **Today**, also available in the palette as **Go to today**, recentres on the week containing the server’s company-local date and keeps the current zoom. It can recentre again within the same week. The ordinary Schedule toolbar appears after the company date arrives. Before that, palette **Go to today** can navigate to Schedule, which waits for its own company-date check. That click leaves the viewport unchanged and queues no recentre. Select **Today** again once the date arrives.

## User flow

```mermaid
flowchart TD
  A["Viewer selects Today"]
  B["Schedule returns to the current company week"]
  C["Viewport scrolls to the recentered date"]
  A --> B
  B --> C
  TODAY["Choose Go to today in the palette"] -->|Company date available| B
  TODAY -->|Company date unavailable| HOLD["Open Schedule’s date gate without moving or queuing a recenter"]
  HOLD -->|Company date later loads| AGAIN["Choose Today again to recenter"]
  PALETTE["Choose Go to date in the palette"] --> DATE["Move to the configured week containing the typed date at the same zoom"]
```
