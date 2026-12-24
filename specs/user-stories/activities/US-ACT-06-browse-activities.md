# US-ACT-06 — Browse activities by work kind

As a company member, I want to browse the activity catalogue by work kind and project so that I can find the activity that fits a booking.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner. Viewer and View as member can browse. Add, Edit and Archive require planning write access.

**Entry:** Menu → **Activities** (`/activities`), or select an activity in the command palette.

**Documentation:** [Activities](../../docs/using/activities.md#activities)

**Source:** [ActivityList](../../../apps/frontend/src/components/activities/ActivityList.tsx#L281)

**Coverage:** [Activity list grouping, order, paging, search and empty states](../../../apps/frontend/src/components/activities/ActivityList.test.tsx)

## Acceptance criteria

- When multiple groups are available, the tabs start with **All** selected, followed by **Internal activities**, **All-projects activities** and **Project-specific activities**. **All** shows the full catalogue; selecting a group shows only that group. Each group keeps its search and page. Existing links open the corresponding group, and browser Back and Forward restore earlier selections. The tabs are hidden when only one group is available.

- **Internal activities**, **All-projects activities** and **Project-specific activities** appear in that order. Internal and all-projects lists sort by name with stable IDs breaking ties. Project-specific activities group by displayed client name and then displayed project name, with activities sorted by name within a project; stable IDs break ties at each level. Unresolved references use **Unavailable client** or **Unavailable project**, after named groups at the corresponding level. Archived activities and work hidden by archived parents are excluded from the active list.
- An empty section shows the matching **No internal activities yet.**, **No all-projects activities yet.** or **No project-specific activities yet.** message. With planning write access, **Add activity** opens the [create form](US-ACT-01-add-activity.md).
- Each section pages on its own, 25 activities at a time, and shows a search above 10 activities. Search matches the activity name; Project-specific search also matches the client and project name. Search returns that section to page 1. A section with no search matches shows **Nothing matches** and **Clear search**, distinct from its empty-list state. Project-specific activities are paged one activity at a time, so a client or project continued on the next page repeats its headings there.
- Selecting a palette result opens the catalogue on the page holding that active row, clearing that section's search, and focuses the row. A malformed bookmark or an ID with no active row opens the catalogue without moving focus to an activity row.

## User flow

```mermaid
flowchart TD
  OPEN["Open Activities from the menu or select an activity from the command palette"] -->|All selected by default| SECTIONS["Browse Internal, All-projects and Project-specific activity groups"]
  SECTIONS -->|Choose a group| ONE["Show only that group"]
  ONE -->|Choose All| SECTIONS
  ONE -->|Back or Forward| PREVIOUS["Restore an earlier group selection"]
  SECTIONS -->|Section has more than 10 activities| SEARCH["Search that section by activity name; Project-specific also matches client and project"]
  SECTIONS -->|Section has more than 25 matching activities| PAGE["Move through that section's pages; project and client headings repeat when their rows continue"]
  SEARCH -->|No matches| NOMATCH["See Nothing matches; Clear search restores focus and page 1"]
  SECTIONS -->|Section empty| EMPTY["Read the guidance for that work kind"]
  SECTIONS -->|Project-specific rows exist| NEST["Find the client, project and activity"]
  SECTIONS -->|Active activity chosen from palette| FOCUS["Continue from the focused activity row"]
  SECTIONS -->|Writer chooses Add activity| ADD["Open the activity form"]
```
