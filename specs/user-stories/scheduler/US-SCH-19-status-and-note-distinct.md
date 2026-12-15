# US-SCH-19 — Allocation status and notes are visually distinct on the bar

As an Editor, I want status and notes to look distinct on allocation bars so that I can read important booking details at a glance.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](../../docs/using/read-the-schedule.md#read-a-booking-bar)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Tentative allocations use hatching and a dashed border. Confirmed uses the standard bar. Completed adds a checkmark that can be truncated with the label.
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

## Code flow

```mermaid
flowchart TD
  Model["schedulerRowModel builds BarLayout from projected allocation"] --> Status["BarTrigger in AllocationBar sets data-status"]
  Status -->|Tentative| Tentative["Render hatching and dashed inline border"]
  Status -->|Completed| Completed["Put check glyph in truncatable label"]
  Status -->|Confirmed| Standard["Render standard bar"]
  Model --> Note{"Note present?"}
  Note -->|yes| Bullet["BarContents appends a bullet in the truncatable label"]
  Note -->|no| Plain["No note bullet"]
  Model --> Name["AllocationBar builds role-specific accessible name"]
  Name -->|editable| Presence["Announce Note presence"]
  Name -->|read-only| Text["Include Note text"]
```

The accessible label names Tentative and Completed where applicable. Confirmed uses the ordinary label.

**Code references:**

- [schedulerRowModel.ts](../../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L93)
- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L314)
- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L369)
- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L59)
- [metadata.ts](../../../apps/frontend/src/lib/metadata.ts#L69)
