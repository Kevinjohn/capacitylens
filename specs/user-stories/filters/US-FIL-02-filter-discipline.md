# US-FIL-02 — Filter by discipline

As a company member, I want to filter resources by discipline so that I can focus on one team.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Filter by discipline** appears only when disciplines are enabled and at least one exists; it defaults to **All disciplines** and lists the disciplines in schedule order after it.
- Selecting a discipline shows only the resources in that discipline; **All disciplines** removes the discipline restriction. Other filters still apply.

## User flow

```mermaid
flowchart TD
  N1["Open filters"]
  N2["choose a discipline"]
  N3["only that resource group remains"]
  N4["choose All disciplines to remove the discipline restriction"]
  N1 --> N2
  N2 --> N3
  N3 --> N4
```
