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

## Code flow

The keyboard gesture joins [Edit an allocation](../allocation/US-ALL-02-edit.md#code-flow) at `updateAllocation`. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers the shared receipt and read recovery.

```mermaid
flowchart TD
  lane["ResourceLane renders bars; the layer is inert in Time off mode"] --> key["Work mode: dispatchBarKeyboardAction ignores repeated keydown"]
  lane -->|Native focus under the sticky header| visible["AllocationBar scrolls the focused bar into view, then opens its popover"]
  key -->|Escape with open popover and no drag| hide["closePopoverOnEscape hides the popover, including for Viewers"]
  key -->|Editing allowed, Enter or Space| open["activateBarFromKeyboard calls onEdit when supplied"]
  key -->|Editing allowed, Left or Right without Ctrl or Meta| calc["nudgeAllocation calls resolveBookingLanding for a move, Alt start resize or Shift end resize"]
  calc -->|Blocked or unchanged| skip["No write; show the applicable warning"]
  calc -->|Changed and valid| save["saveKeyboardGesture calls updateAllocation with dates and rescaled hours for Days-mode resize"]
  save -->|Changed| focus["Report a cap if needed; restore focus if still mounted in the same company; announce capacity once settled"]
  save -->|Refused or unconfirmed| failure["Shared planning recovery handles conflicts and 403. Other rejections can raise a caller notice"]
```

**Code references:** [ResourceLane.tsx:34](../../../apps/frontend/src/components/scheduler/ResourceLane.tsx#L34) · [AllocationBar.tsx:28](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L28) · [AllocationBar.tsx:113](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L113) · [AllocationBar.tsx:153](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L153) · [useAllocationGesture.ts:373](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L373) · [useAllocationGesture.ts:283](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L283) · [useAllocationGesture.ts:312](../../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L312)
