# US-KBD-01 — Operate schedule allocations by keyboard

As a keyboard-only scheduler, I want to focus, move, resize, and open allocation bars by keyboard so that I can manage work without dragging.

**Status:** Current

**Access:** Owner, Admin, Editor; Viewer is read-only

**Entry:** Schedule in Work mode → focus a mounted allocation bar

**Documentation:** [Read The Schedule](../../docs/using/read-the-schedule.md)

**Source:** [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx)

## Acceptance criteria

- In Work mode, a mounted bar has a role-appropriate accessible name. Focus opens its popover for both writers and Viewers. Escape dismisses it when there is no active drag.
- When native focus lands on a bar under the sticky date header, the bar scrolls into view before the focus handler opens its popover.
- For writers, Enter or Space opens editing when the bar has an edit handler. Left and Right move the bar, Alt plus Left or Right resizes the start, and Shift plus Left or Right resizes the end. Ctrl or Meta with arrow keys, repeated keydown and unchanged results do not send a nudge. Moving entirely outside the timeline or resizing without effective days can show a warning.
- Days-mode resize sends recalculated workload and can report a capacity cap. A successful current write can restore focus to the mounted bar, and settled planning data supplies the capacity announcement.

## User flow

```mermaid
flowchart TD
  FOCUS["Focus a visible allocation bar in Work mode"] --> INSPECT["Read its name and popover"]
  INSPECT -->|Escape, with no drag| HIDE["Dismiss the popover"]
  INSPECT -->|Writer presses Enter or Space| EDIT["Open edit when available"]
  INSPECT -->|Writer presses Left or Right, with optional Alt or Shift| NUDGE{"Move or resize allowed?"}
  NUDGE -->|Blocked or unchanged| STAY["Bar remains unchanged; applicable warning appears"]
  NUDGE -->|Acknowledged| CHECK["Updated bar can receive focus; days-mode cap can be announced"]
  NUDGE -->|Refused or unconfirmed| ERROR["View the outcome when shown. Refreshed data can return silently after a conflict"]
```
