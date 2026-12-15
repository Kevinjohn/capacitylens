# US-SCH-15 — Allocation detail popover on hover/focus

As an Editor, I want allocation details available on hover or focus so that I can inspect a booking without opening its form.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](https://kevinjohn.github.io/capacitylens/using/read-the-schedule.html#check-a-booking-s-details)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- In Work mode, hovering over or focusing an allocation bar opens its detail popover. Escape, blur, pointer leave or an editor’s pointer-down on the bar dismisses it, including a click below the drag threshold. Hover and focus events during an active pointer gesture leave the popover closed through release.
- The popover shows the activity name; **{project} · {client}** when both are available, or just the available project or client; the date range; hours per day (not in Blocks mode or for external resources); **Tentative** or **Completed** when applicable; **Series through {end}** for a repeating allocation; the Task when Show task field in schedule is on; and the Note when present.

## User flow

```mermaid
flowchart TD
  Mode["Viewer uses Work mode"] --> A["Point to or focus an allocation bar"]
  A --> B["Inspect details without opening the edit form"]
  B -->|pointer leaves, focus moves, or Escape| C["Close popover"]
  B -->|Editor presses pointer down| C
  B -->|eligible editor activates bar| Edit["Open edit form"]
```

## Code flow

```mermaid
flowchart TD
  Layer["BarsLayer renders work bars for permitted Schedule readers"] --> Mode{"Work draw mode?"}
  Mode -->|Time off| Inert["Inert bars"]
  Mode -->|Work| Gesture{"Pointer gesture phase"}
  Gesture -->|Armed or dragging| Close
  Gesture -->|Idle| Open["AllocationBar hover or focus sets popoverOpen"]
  Open --> View["AllocationBar opens TooltipRoot and BarPopover"]
  View --> Details["Render safe projected attribution, dates and details"]
  View -->|blur, pointer leave or Escape| Close["Clear popoverOpen"]
  View -->|Editor pointer-down before threshold| Close
```

Projected attribution may contain both client and project or just the one available value. The spoken bar name gives note presence for writers and the note text for readers when present. See [Edit an allocation](../allocation/US-ALL-02-edit.md) for editor activation.

**Code references:**

- [ResourceLane.tsx](../../../apps/frontend/src/components/scheduler/ResourceLane.tsx#L34)
- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L113)
- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L227)
- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L447)
- [useDragResize.ts](../../../apps/frontend/src/hooks/useDragResize.ts)
