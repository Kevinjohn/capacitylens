# US-SCH-19 — Allocation status and notes are visually distinct on the bar

As an Editor, I want status and notes to look distinct on allocation bars so that I can read important booking details at a glance.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](../../docs/using/read-the-schedule.md#read-a-booking-bar)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Tentative allocations use hatching and a dashed border. Confirmed uses the standard bar. Completed adds a checkmark that can be truncated with the label. The bar’s accessible name states Tentative or Completed, and adds nothing for Confirmed.
- A note appends a bullet to its visible bar label when it fits. In Work mode, hover or focus for status and note details.

## User flow

```mermaid
flowchart TD
  A["Viewer looks at allocation bars"]
  B["Look for tentative hatching or the completed checkmark if it fits"]
  C["Look for the note bullet if it fits, or hover or focus for details"]
  A --> B
  B --> C
```
