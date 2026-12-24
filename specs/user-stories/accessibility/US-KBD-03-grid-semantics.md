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
