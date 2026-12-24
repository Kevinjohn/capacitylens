# US-FIL-04 — Filter by project

As a company member, I want to filter allocations by project so that I can focus on work for that project.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Filter by project** defaults to **All projects**, followed by active projects ordered by projected client name, then projected project name. Each option includes the client when available, as **Client / Project**. Choosing a project shows its matching bars on matching rows. Eligible resources with no matching work are hidden unless **Show unallocated** is checked, in which case they dim and can show other work allowed by **Tentative**. All projects work assigned to the chosen project also matches.
- With a client selected, the choices are that client’s projects (a still-active project that moved to another client remains listed if already selected). Choosing a different client clears a project that does not belong to it; **All projects** removes just the project restriction. **Clear filters** resets every committed filter. If a project that moved stays selected with its old client, work must still match both.

## User flow

```mermaid
flowchart TD
  N1["Choose a project"]
  N2["matching rows show project work; unmatched rows hide or dim"]
  B1["Client selected: project choices follow that client"]
  B2["Clear filters resets the schedule filters. Company visibility settings still apply"]
  N1 --> N2
  N1 -.-> B1
  N1 -.-> B2
  N1 -.-> A["All projects clears the project choice; other restrictions can remain"]
```
