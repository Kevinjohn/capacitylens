# US-KBD-03 — Understand the schedule grid with assistive technology

As a screen-reader user, I want schedule rows and capacity summaries exposed semantically so that I can understand the schedule without colour cues.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Schedule grid accessibility tree

**Documentation:** [Read The Schedule](../../docs/using/read-the-schedule.md)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Schedule exposes a two-column grid, with indexed header, group and resource rows. The resource identity uses a row header and its lane uses a grid cell. The grid mounts all projected, expanded rows. Collapsed resource rows are omitted and indices follow the rendered order.
- Text in the row header includes a two-week overbooked cue when applicable, materialised timeline counts for conflicts, half-day capacity and overlapping personal time-off entries, and optional personal utilisation for the visible date window on capacity-tracked rows.
- Work mode includes an allocation count for the rendered row. Time off mode omits the allocation count.

## User flow

```mermaid
flowchart TD
  human1["Navigate the schedule grid with a screen reader"]
  human2["Hear column headings, indexed groups and mounted resource rows"]
  human3["Hear applicable two-week overbooking, timeline counts and visible-window utilisation"]
  human4["Understand status without color alone"]
  human1 --> human2
  human2 --> human3
  human3 --> human4
```

## Code flow

```mermaid
flowchart TD
  model["SchedulerGridSurface supplies grid role, two columns and logical row count"] --> columns["SchedulerGridHeader names column headers at row one"]
  model --> rows["SchedulerGridRows mounts projected, expanded rows with indices"]
  rows --> group["SchedulerGridGroupHeader exposes indexed group heading and collapsed or utilisation summary"]
  rows --> header["SchedulerGridRowHeader renders rowheader in column one"]
  header --> summary["buildRowScreenReaderSummary distinguishes two-week overSoon from timeline counts"]
  summary --> conditional["Include personal utilisation when enabled and tracked; omit allocation count in Time off mode"]
  conditional --> text["Render nonempty summary parts in sr-only text"]
  rows --> cell["ResourceLane provides gridcell in column two"]
```

**Code references:** [SchedulerGridHeader](../../../apps/frontend/src/components/scheduler/SchedulerGridHeader.tsx#L18) · [SchedulerGridGroupHeader](../../../apps/frontend/src/components/scheduler/SchedulerGridGroupHeader.tsx#L47) · [SchedulerGridRows](../../../apps/frontend/src/components/scheduler/SchedulerGridRows.tsx#L36) · [SchedulerGridSurface](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L259) · [SchedulerGridRowHeader](../../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L143) · [buildRowScreenReaderSummary.ts:17](../../../apps/frontend/src/components/scheduler/buildRowScreenReaderSummary.ts#L17) · [ResourceLane.tsx:218](../../../apps/frontend/src/components/scheduler/ResourceLane.tsx#L218)
