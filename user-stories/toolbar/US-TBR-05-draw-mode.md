# US-TBR-05 — Switch Work / Time-off draw mode

As an Editor, I want to switch between Work and Time off draw modes so that a lane gesture opens the matching form.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters → Draw mode

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [SchedulerToolbar.tsx](../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- Editors, Admins and Owners can choose **Work** or **Time off** in **Show filters**. Work is the initial mode. A mode change is announced. Time off mode makes allocation bars inert.
- In either mode, click an eligible day for a one-day form or drag a range starting on an eligible day. The pointer start is checked when starting and releasing the gesture, including working days, holiday closures and existing time off. Escape, pointer cancellation or a change to the active gesture context cancels it.
- The ordered span’s start is checked again before the form opens. The final Work check includes closures. The Time off check at this final stage skips closures and refuses external recipients.
- The row **+** uses the selected mode and opens the form at the shown left-edge date. The form’s own validation applies. The **+** is unavailable for external parties in Time off mode.

## User flow

```mermaid
flowchart TD
  OPEN["Choose Show filters, then Work or Time off"] --> LANE["Click a day, drag in a row, or use row +"]
  LANE -->|Click or drag| CHECK{"Start and resulting span are allowed?"}
  CHECK -->|No or gesture cancelled| STOP["No form opens"]
  CHECK -->|Yes| MODE{"Selected mode"}
  LANE -->|Available row +| MODE
  MODE -->|Work| WORK["Allocation form opens for one day or the drawn range"]
  MODE -->|Time off| OFF["Time off form opens for one day or the drawn range"]
```

## Code flow

```mermaid
flowchart TD
  TOOL["SchedulerToolbarFilters renders Draw mode for writers"] --> MODE["setDrawMode updates ui.drawMode, initially Work"]
  MODE --> A11Y["useSchedulerInteractions announces mode. BarsLayer sets inert in Time off"]
  MODE --> ARM{"useResourceLaneInteraction beginGesture sees eligible pointer start?"}
  ARM -->|No| NONE["No form"]
  ARM -->|Yes| ACTIVE{"Same active gesture at pointer release?"}
  ACTIVE -->|Cancelled or context changed| NONE
  ACTIVE -->|Yes| FINISH{"finishGesture checks pointer start again"}
  FINISH -->|Blocked| NONE
  FINISH -->|Click or valid drag| OPEN{"openDrawDialog checks final ordered start"}
  OPEN -->|Blocked, or Time off on external| NONE
  OPEN -->|Accepted date span| FORM["SchedulerDialogHost renders seeded mode-specific form"]
  MODE --> PLUS["ResourceActions row + uses visibleStartDate directly if allowed in this mode"]
  PLUS --> FORM
```

The initial lane gate includes closures even for Time off. The final `openDrawDialog` Time off check supplies no closures. See [Draw Work](../scheduler/US-SCH-02-draw-allocation.md), [draw Time off](../scheduler/US-SCH-03-draw-time-off.md) and [row +](../scheduler/US-SCH-17-row-quick-create.md) for their form handoffs.

**Code references:** [schedulerRowModel.ts:129](../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L129) · [useResourceLaneInteraction.ts:34](../../apps/frontend/src/components/scheduler/useResourceLaneInteraction.ts#L34) · [SchedulerGridRow.tsx:95](../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L95) ·

- [SchedulerToolbar.tsx](../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx#L77)
- [SchedulerToolbarSections.tsx](../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx#L152)
- [schedulerSlice.ts](../../apps/frontend/src/store/slices/schedulerSlice.ts#L50)
- [schedulerSlice.ts](../../apps/frontend/src/store/slices/schedulerSlice.ts#L218)
- [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L116)
- [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L152)
- [ResourceLane.tsx](../../apps/frontend/src/components/scheduler/ResourceLane.tsx#L34)
- [SchedulerGridRow.tsx](../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L128)
- [schedulerRowModel.ts](../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L120)
- [useResourceLaneInteraction.ts](../../apps/frontend/src/components/scheduler/useResourceLaneInteraction.ts#L53)
