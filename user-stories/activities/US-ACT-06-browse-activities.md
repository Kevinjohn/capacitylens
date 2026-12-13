# US-ACT-06 — Browse activities by work kind

As a company member, I want to browse the activity catalogue by work kind and project so that I can find the activity that fits a booking.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner. Viewer and View as member can browse. Add, Edit and Archive require planning write access.

**Entry:** Menu → **Activities** (`/activities`), or select an activity in the command palette.

**Documentation:** [Activities](../../docs-src/using/activities.md#activities)

**Source:** [ActivityList](../../apps/frontend/src/components/activities/ActivityList.tsx#L259)

**Coverage:** [Activity list grouping, order, paging, search and empty states](../../apps/frontend/src/components/activities/ActivityList.test.tsx)

## Acceptance criteria

- When multiple groups are available, a selector shows **All** selected by default plus **Internal activities**, **All-projects activities** and **Project-specific activities**. **All** shows the full catalogue; selecting a group shows only that group and moves focus to its heading. Each group keeps its search and page. Existing links open the corresponding group, and browser Back and Forward restore earlier selections. The selector is hidden when only one group is available.

- **Internal activities**, **All-projects activities** and **Project-specific activities** appear in that order. Internal and all-projects lists sort by name with stable IDs breaking ties. Project-specific activities group by displayed client name and then displayed project name, with activities sorted by name within a project; stable IDs break ties at each level. Unresolved references use **Unavailable client** or **Unavailable project**, after named groups at the corresponding level. Archived activities and work hidden by archived parents are excluded from the active list.
- An empty section shows the matching **No internal activities yet.**, **No all-projects activities yet.** or **No project-specific activities yet.** message. With planning write access, **Add activity** opens the [create form](US-ACT-01-add-activity.md).
- Each section pages on its own, 25 activities at a time, and shows a search above 10 activities. Search matches the activity name; Project-specific search also matches the client and project name. Search returns that section to page 1. A section with no search matches shows **Nothing matches** and **Clear search**, distinct from its empty-list state. Project-specific activities are paged one activity at a time, so a client or project continued on the next page repeats its headings there.
- Selecting a palette result opens the catalogue on the page holding that active row, clearing that section's search, and focuses the row. A malformed bookmark or an ID with no active row opens the catalogue without moving focus to an activity row.

## User flow

```mermaid
flowchart TD
  OPEN["Open Activities from the menu or select an activity from the command palette"] -->|All selected by default| SECTIONS["Browse Internal, All-projects and Project-specific activity groups"]
  SECTIONS -->|Choose a group| ONE["Show only that group and focus its heading"]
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

## Code flow

The catalogue uses the role-projected [planning read](../REFERENCE.md#planning-reads-and-writes).

```mermaid
flowchart TD
  ROUTE["ActivityRoute decodes the activity fragment when valid"] --> DATA["ActivityList reads useActiveScopedData"]
  DATA --> MODEL["buildActivityListModel orders activity kinds and groups project activities using projected names"]
  MODEL --> SECTIONS["ActivitySections renders the three ordered sections and their own empty states"]
  SECTIONS --> PAGES["Each section has independent useClientPagedList state: case-insensitive search resets page 1 and 25 activity rows form a page; Project-specific pages flattened rows and regroups each page"]
  PAGES -->|No search matches| NOMATCH["ClientPagedListContent shows Nothing matches and Clear search restores input focus"]
  PAGES -->|Rows match| SHOW["ClientPagedListContent shows rows and a footer only when more than one page is needed"]
  PAGES -->|Selected ID is in a section| JUMP["That section clears its search and shows the page holding the row"]
  JUMP --> FOCUS["ActivityRows sets the row ref and ActivityList focuses it"]
  SECTIONS -->|No mounted match| STAY["Keep the complete catalogue without activity-row focus"]
  SECTIONS --> ACCESS["ListPage and EntityRows expose management controls only when useCanEdit allows"]
```

**Code references:** [ActivityRoute](../../apps/frontend/src/router.tsx#L136) · [ActivityRows](../../apps/frontend/src/components/activities/ActivityList.tsx#L38) · [ActivitySections](../../apps/frontend/src/components/activities/ActivityList.tsx#L221) · [ActivityList](../../apps/frontend/src/components/activities/ActivityList.tsx#L259) · [ClientPagedListContent](../../apps/frontend/src/components/common/ClientPagedListContent.tsx) · [useClientPagedList](../../apps/frontend/src/components/common/useClientPagedList.ts) · [buildActivityListModel](../../apps/frontend/src/components/activities/activityListModel.ts#L85) · [List controls](../../apps/frontend/src/components/common/crudButtons.tsx)
