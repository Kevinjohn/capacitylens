# US-SCH-16 — Collapse and expand a Schedule group

As an Editor, I want to collapse and expand Schedule groups so that I can focus the Schedule on selected teams.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](https://kevinjohn.github.io/capacitylens/using/read-the-schedule.html#find-a-person-s-row)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- Selecting a discipline, fallback or **External party** group heading collapses its projected resource rows and shows **{count} hidden**. Keyboard users can activate the same button and hear its expanded state.
- Selecting it again expands the group. This changes the current Schedule view. The overall utilisation still includes tracked rows in collapsed groups.

## User flow

```mermaid
flowchart TD
  A["Viewer selects a group heading"]
  B["Resource rows collapse and hidden count appears"]
  C["Viewer selects the heading again"]
  D["Resource rows return"]
  A --> B
  B --> C
  C --> D
```
