# US-PRJ-07 — Browse active projects by client

As a company member, I want to see which client owns each active project so that I can identify work in the project catalogue.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner. Viewer and View as member can browse. Add, Edit and Archive require planning write access.

**Entry:** Menu → **Projects** (`/projects`).

**Documentation:** [Browse projects](../../docs/using/projects.md#browse-projects)

**Source:** [ProjectList](../../../apps/frontend/src/components/projects/ProjectList.tsx)

**Coverage:** [Project list](../../../apps/frontend/src/components/projects/ProjectList.test.tsx) · [Directory to Schedule](../../../e2e/directory-schedule.db.spec.ts)

## Acceptance criteria

- Select the calendar button **View {name} in the schedule** to replace previous Schedule filters with the selected project and its client. Viewers can do this without edit access. The directory shortcut does not change any records.
- Rows show each active project’s name, client name and colour, sorted first by the client’s role-projected ordering name, then the project’s; stable IDs break ties at each level. Internal projects remain in the list and appear neutral grey. An unresolved client shows **(no client)**. Projects archived directly or hidden by an archived client are excluded.
- With no active projects the page shows **No projects yet.** The **Add your first project** shortcut and the heading’s **Add project** action open the same [create form](US-PRJ-01-add-project.md) for writers. Browsing changes no project data.
- The list shows 25 projects per page; its page footer (**Showing 1–25 of 64**, **Previous**, page numbers and **Next**) appears only when there are more. Removing or archiving the last row on a page shows the new last page. Above 10 projects a **Search Projects** field filters as you type by project or client name, ignoring case, and returns to the first page. A search without matches shows **Nothing matches** with **Clear search**, which returns focus to the field, distinct from the empty state.

## User flow

```mermaid
flowchart TD
  OPEN["Open Projects"] --> ROWS{"Any active projects?"}
  ROWS -->|Yes| BROWSE["Read each project's name, client and colour in client order"]
  BROWSE -->|Select calendar| SCHEDULE["Show bookings for the selected project on Schedule"]
  BROWSE -->|Search Projects appears above 10 rows| SEARCH["Type a case-insensitive project or client name search; results return to page 1"]
  BROWSE -->|More than 25 matching rows| PAGE["Move between pages; the footer shows the displayed range"]
  SEARCH -->|No matches| NOMATCH["See Nothing matches; Clear search restores the list and focuses search"]
  ROWS -->|No| EMPTY["See No projects yet."]
  EMPTY -->|Writer chooses Add your first project| CREATE["Open Add project"]
```

## Code flow

The active list uses the role-projected [planning read](../REFERENCE.md#planning-reads-and-writes). [Restore an archived project](US-PRJ-06-restore-project.md) owns the separate archive path.

```mermaid
flowchart TD
  ROUTE["Company route renders ProjectList"] --> DATA["useActiveScopedData supplies active projects and clients"]
  DATA --> SORT["createClientProjectDisplayNameComparator orders by projected client and project names"]
  SORT -->|Rows exist| PAGE["useClientPagedList filters by project or client name and slices 25 rows; search resets to page 1 and a shortened last page is clamped"]
  PAGE --> ITEMS["ClientPagedListContent renders search, rows and footer only when needed; ProjectItems resolves client names and colours"]
  ITEMS -->|Calendar| FILTER["Clear previous filters and apply the project and its client before navigating to Schedule"]
  PAGE -->|Search has no matches| NOMATCH["Show Nothing matches and Clear search; clearing restores focus to search"]
  SORT -->|Empty| EMPTY["EmptyState shows guidance and evaluates useCanEdit for its create shortcut"]
  EMPTY -->|Writer chooses shortcut| CREATE["useEntityListState.create opens ProjectForm"]
```

**Code references:** [Projects route](../../../apps/frontend/src/router.tsx#L182) · [ProjectItems](../../../apps/frontend/src/components/projects/ProjectList.tsx) · [ProjectList](../../../apps/frontend/src/components/projects/ProjectList.tsx) · [Project ordering](../../../apps/frontend/src/lib/displayOrder.ts) · [ClientPagedListContent](../../../apps/frontend/src/components/common/ClientPagedListContent.tsx) · [useClientPagedList](../../../apps/frontend/src/components/common/useClientPagedList.ts) · [Project colour](../../../apps/frontend/src/lib/barColors.ts#L27) · [EmptyState](../../../apps/frontend/src/components/common/EmptyState.tsx#L15)
