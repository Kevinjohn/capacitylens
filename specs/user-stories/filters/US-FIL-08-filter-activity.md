# US-FIL-08 — Filter by activity (the activity lens)

As a company member, I want an activity lens across projects so that I can review internal or All projects work by activity.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Filter by activity** defaults to **All activities**, followed by an **Internal** group (**Internal — All**, then internal activities by name) and an **All projects** group (**All projects — All**, then all-projects activities by name). Each group appears only when it has active options. Use **Filter by project** to see work on project-specific activities.
- Choosing **Internal — All** or **All projects — All** shows matching bars of that kind; choosing one activity matches bars on that activity.
- Selecting a specific activity or kind resets **Filter by client** and **Filter by project** to All. Selecting a specific client or project resets **Filter by activity** to **All activities**. Choosing an All option clears its restriction and leaves the other filter family alone.
- **Show unallocated** works under the activity lens. The dropdown is absent when the company has no internal or all-projects activities and no activity lens is selected. A selection that loses its option shows a disabled **Unavailable activity** entry above **All activities** until another option is selected or the lens is reset. If a selected activity becomes project-specific, its option becomes unavailable but its bookings can still match the retained activity ID.

## User flow

```mermaid
flowchart TD
  N1["Choose an activity lens"]
  N2["Client and project clear. Matching activity bars remain across projects"]
  N3["Choose All activities to clear the activity restriction"]
  N1 --> N2
  N2 --> N3
  N2 -->|Choose a specific client or project| OTHER["Activity resets to All activities"]
  N2 -->|Current option becomes unavailable| MISSING["Unavailable activity appears. Bookings for the same activity can still show after a change to Project-specific"]
  MISSING --> CLEAR["Choose another option or All activities"]
```
