# US-KBD-01 — Operate schedule allocations by keyboard

As a keyboard-only scheduler, I want to focus, move, resize, and open allocation bars by keyboard so that I can manage work without dragging.

**Status:** Current

**Access:** Owner, Admin, Editor; Viewer is read-only

**Entry:** Schedule in Work mode → focus a mounted allocation bar

**Documentation:** [Read The Schedule](../../docs-src/using/read-the-schedule.md)

**Source:** [AllocationBar.tsx](../../apps/frontend/src/components/scheduler/AllocationBar.tsx)

## Acceptance criteria

- In Work mode, a mounted bar has a role-appropriate accessible name. Focus opens its popover for both writers and Viewers. Escape dismisses it when there is no active drag.
- For writers, Enter or Space opens editing when the bar has an edit handler. Left and Right move the bar, Alt plus Left or Right resizes the start, and Shift plus Left or Right resizes the end. Ctrl or Meta with arrow keys, repeated keydown, unchanged results and invalid spans do not send a nudge. Moving entirely outside the timeline or resizing without effective days can show a warning.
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
  NUDGE -->|Refused or unconfirmed| ERROR["See the planning problem and check current data before retrying"]
```

## Code flow

The allocation mutation and server checks are traced in [US-ALL-02](../allocation/US-ALL-02-edit.md#code-flow). The keyboard path uses the live store action after gesture checks. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for receipt and read recovery.

```mermaid
flowchart TD
  lane["ResourceLane BarsLayer renders AllocationBar and makes the layer inert in Time off mode"] --> bar["Work mode: AllocationBar handles keydown"]
  bar --> repeat{"Repeated keydown?"}
  repeat -->|yes| ignore["Leave the bar unchanged"]
  repeat -->|no| escape{"Escape with open popover and no drag?"}
  escape -->|yes| hide["closePopoverOnEscape hides the popover"]
  escape -->|no| edit{"useCanEdit allows editing?"}
  edit -->|no| ignore
  edit -->|Enter or Space| open["activateBarFromKeyboard calls onEdit with allocation ID when supplied"]
  edit -->|Left or Right without Ctrl or Meta| nudge["nudgeBarFromKeyboard calls nudge with move, Alt start resize or Shift end resize"]
  nudge --> calc{"nudgeAllocation finds a valid changed span?"}
  calc -->|no| skip["Blocked or unchanged gesture sends no write"]
  calc -->|yes| save["saveKeyboardGesture calls live updateAllocation; days-mode resize includes rescaled hours"]
  save -->|changed| focus["Report cap if needed, schedule focus on mounted bar in same company, and announce capacity once planning is no longer writing"]
  save -->|refused or unconfirmed| failure["Surface applicable error or planning recovery"]
```

**Code references:** [ResourceLane.tsx:34](../../apps/frontend/src/components/scheduler/ResourceLane.tsx#L34) · [AllocationBar.tsx:28](../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L28) · [AllocationBar.tsx:113](../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L113) · [AllocationBar.tsx:153](../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L153) · [useAllocationGesture.ts:451](../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L451) · [useAllocationGesture.ts:362](../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L362) · [useAllocationGesture.ts:398](../../apps/frontend/src/components/scheduler/useAllocationGesture.ts#L398)
