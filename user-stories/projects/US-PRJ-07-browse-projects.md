# US-PRJ-07 — Browse active projects by client

As a company member, I want to see which client owns each active project so that I can identify work in the project catalogue.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner. Viewer and View as member can browse. Add, Edit and Archive require planning write access.

**Entry:** Menu → **Projects** (`/projects`).

**Documentation:** [Browse projects](../../docs-src/using/projects.md#browse-projects)

**Source:** [ProjectList](../../apps/frontend/src/components/projects/ProjectList.tsx#L53)

**Coverage:** [Project list](../../apps/frontend/src/components/projects/ProjectList.test.tsx)

## Acceptance criteria

- Rows show each active project’s name, client name and colour, sorted first by the client’s role-projected ordering name, then the project’s. Internal projects remain in the list and appear neutral grey. An unresolved client shows **(no client)**. Projects archived directly or hidden by an archived client are excluded.
- With no active projects the page shows **No projects yet.** The **Add your first project** shortcut and the heading’s **Add project** action open the same [create form](US-PRJ-01-add-project.md) for writers. Browsing changes no project data.

## User flow

```mermaid
flowchart TD
  OPEN["Open Projects"] --> ROWS{"Any active projects?"}
  ROWS -->|Yes| BROWSE["Read each project's name, client and colour in client order"]
  ROWS -->|No| EMPTY["See No projects yet."]
  EMPTY -->|Writer chooses Add your first project| CREATE["Open Add project"]
```

## Code flow

The active list uses the role-projected [planning read](../REFERENCE.md#planning-reads-and-writes). [Restore an archived project](US-PRJ-06-restore-project.md) owns the separate archive path.

```mermaid
flowchart TD
  ROUTE["Company route renders ProjectList"] --> DATA["useActiveScopedData supplies active projects and clients"]
  DATA --> SORT["createClientProjectDisplayNameComparator orders by projected client and project names"]
  SORT -->|Rows exist| ITEMS["ProjectItems resolves the client name and resolveProjectColor renders each swatch"]
  SORT -->|Empty| EMPTY["EmptyState shows guidance and evaluates useCanEdit for its create shortcut"]
  EMPTY -->|Writer chooses shortcut| CREATE["useEntityListState.create opens ProjectForm"]
```

**Code references:** [Projects route](../../apps/frontend/src/router.tsx#L180) · [ProjectItems](../../apps/frontend/src/components/projects/ProjectList.tsx#L29) · [ProjectList](../../apps/frontend/src/components/projects/ProjectList.tsx#L53) · [Project ordering](../../apps/frontend/src/lib/displayOrder.ts) · [Project colour](../../apps/frontend/src/lib/barColors.ts#L27) · [EmptyState](../../apps/frontend/src/components/common/EmptyState.tsx#L15)
