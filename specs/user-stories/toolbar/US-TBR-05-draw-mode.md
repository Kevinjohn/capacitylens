# US-TBR-05 — Switch Work / Time-off draw mode

As an Editor, I want to switch between Work and Time off draw modes so that a lane gesture opens the matching form.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters → Draw mode

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- Editors, Admins and Owners can choose **Work** or **Time off** in **Show filters**. Work is the initial mode. A mode change is announced. Time off mode makes allocation bars inert.
- In either mode, click an eligible day or drag from one. The gesture checks the original pointer day at start and release, including the working calendar, company closures and existing time off. Escape, pointer cancellation or changed days, geometry or resource identity can cancel a gesture. Switching modes alone keeps it active and the current mode determines the form on release.
- The ordered span’s start is checked before the form opens. Later blocked dates can still be included. The final Work check includes closures. The Time off check at this final stage skips closures and refuses external recipients.
- The row **+** uses the selected mode and opens the form at the shown left-edge date. The form’s own validation applies. The **+** is unavailable for external parties in Time off mode.

## User flow

```mermaid
flowchart TD
  OPEN["Choose Show filters, then Work or Time off"] --> LANE["Click a day, drag in a row, or use row +"]
  LANE -->|Click or drag| CHECK{"Pointer-origin and ordered start pass the calendar checks?"}
  CHECK -->|No or gesture cancelled| STOP["No form opens"]
  CHECK -->|Yes| MODE{"Current mode when the form opens?"}
  LANE -->|Available row +| MODE
  MODE -->|Work| WORK["Open the seeded allocation form"]
  MODE -->|Time off on external party| STOP
  MODE -->|Time off on a tracked row| OFF["Time off form opens for one day or the drawn range"]
```
