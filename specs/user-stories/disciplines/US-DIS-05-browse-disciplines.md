# US-DIS-05 — Browse active disciplines

As a company member, I want to see the active disciplines and their colours so that I can identify the teams named on the Schedule.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner when the company enables **Use disciplines**. Viewer and View as member can browse. Add, Edit and Delete require planning write access.

**Entry:** Menu → **Disciplines** (`/disciplines`). A direct visit with disciplines disabled returns to Schedule.

**Documentation:** [Disciplines](../../docs/using/disciplines.md#disciplines)

**Source:** [DisciplineRoute](../../../apps/frontend/src/router.tsx#L106) · [DisciplineList](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx#L18)

**Coverage:** [Discipline list](../../../apps/frontend/src/components/disciplines/DisciplineList.test.tsx)

## Acceptance criteria

- The list shows active discipline names in name order, with stable IDs breaking ties, and their colour swatches. An unset colour appears neutral grey. [Discipline ordering](US-DIS-04-sort-order.md) describes the separate order used in Schedule and Overview.
- An empty list shows **No disciplines yet.** The **Add your first discipline** shortcut and the heading’s **Add discipline** action open the same [create form](US-DIS-01-add-discipline.md) for writers.
- The list shows 25 disciplines per page; its page footer (**Showing 1–25 of 64**, **Previous**, page numbers and **Next**) appears only when there are more. Removing or archiving the last row on a page shows the new last page. Above 10 disciplines a **Search Disciplines** field filters as you type by name, ignoring case, and returns to the first page. A search without matches shows **Nothing matches** with **Clear search**, which returns focus to the field, distinct from the empty state.
- The menu omits **Disciplines** when **Use disciplines** is off. A saved link to `/disciplines` also returns to **Schedule** in that state.

## User flow

```mermaid
flowchart TD
  OPEN["Open Disciplines from the menu or a bookmark"] --> ENABLED{"Does this company use disciplines?"}
  ENABLED -->|No| SCHEDULE["Return to Schedule"]
  ENABLED -->|Yes, rows exist| LIST["Browse active discipline names and colours"]
  LIST -->|Search Disciplines appears above 10 rows| SEARCH["Type a case-insensitive name search; results return to page 1"]
  LIST -->|More than 25 matching rows| PAGE["Move between pages; the footer shows the displayed range"]
  SEARCH -->|No matches| NOMATCH["See Nothing matches; Clear search restores the list and focuses search"]
  ENABLED -->|Yes, empty| EMPTY["See No disciplines yet."]
  EMPTY -->|Writer chooses Add your first discipline| CREATE["Open Add discipline"]
```

## Code flow

The active list uses the authorised [planning read](../REFERENCE.md#planning-reads-and-writes).

```mermaid
flowchart TD
  ROUTE["DisciplineRoute reads hasDisciplinesEnabled"] --> CHECK{"Enabled?"}
  CHECK -->|No| REDIRECT["Navigate to Schedule"]
  CHECK -->|Yes| DATA["DisciplineList reads useActiveScopedData and sorts byName with stable ID tie-break"]
  DATA -->|Rows exist| PAGE["useClientPagedList filters by name and slices 25 rows; search resets to page 1 and a shortened last page is clamped"]
  PAGE --> ROWS["ClientPagedListContent renders search, rows and footer only when needed; EntityRows shows the colour"]
  PAGE -->|Search has no matches| NOMATCH["Show Nothing matches and Clear search; clearing restores focus to search"]
  DATA -->|Empty| EMPTY["EmptyState uses canEdit to gate its Add your first discipline action"]
  EMPTY -->|Writer chooses shortcut| CREATE["useEntityListState.create opens DisciplineForm"]
```

**Code references:** [DisciplineRoute](../../../apps/frontend/src/router.tsx#L106) · [Discipline setting default](../../../apps/frontend/src/store/selectors.ts#L41) · [Menu filtering](../../../apps/frontend/src/components/useVisibleRoutes.ts) · [DisciplineList](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx#L18) · [ClientPagedListContent](../../../apps/frontend/src/components/common/ClientPagedListContent.tsx) · [useClientPagedList](../../../apps/frontend/src/components/common/useClientPagedList.ts) · [EmptyState](../../../apps/frontend/src/components/common/EmptyState.tsx#L15) · [List controls](../../../apps/frontend/src/components/common/crudButtons.tsx)
