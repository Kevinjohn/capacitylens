# US-SET-09 — Snap the schedule to week boundaries

As a company member, I want the schedule to align to week boundaries so that weekly planning stays easy to read.

**Status:** Current — automatic Schedule behaviour; no Settings switch.
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Schedule horizontal scrolling
**Documentation:** [Schedule](../../docs/using/read-the-schedule.md)
**Source:** [useSchedulerViewport.ts](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts), [displayPrefs.ts](../../../apps/frontend/src/lib/displayPrefs.ts)

## Acceptance criteria

- After an eligible free horizontal scroll is idle for 120 ms, the schedule aligns its left edge to the start of the company week. Allocation dragging skips the automatic snap; releasing a drag can leave the view midweek until another eligible scroll. [Navigation snapping](../toolbar/US-TBR-08-week-start-snap.md) covers the related programmatic alignment and drag details.
- This happens automatically; there is no Settings switch.

## User flow

```mermaid
flowchart TD
  A["Scroll the Schedule horizontally"] -->|Free scroll| B["Stop scrolling"]
  B --> C["The visible range aligns to the company week start"]
  A -->|Allocation drag| D["View can remain midweek until another eligible scroll"]
```
