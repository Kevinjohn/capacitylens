# US-ACT-06 — Browse activities by work kind

As a company member, I want to browse the activity catalogue by work kind and project so that I can find the activity that fits a booking.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner. Viewer and View as member can browse. Add, Edit and Archive require planning write access.

**Entry:** Menu → **Activities** (`/activities`), or select an activity in the command palette.

**Documentation:** [Activities](../../docs-src/using/activities.md#activities)

**Source:** [ActivityList](../../apps/frontend/src/components/activities/ActivityList.tsx#L167)

**Coverage:** [Activity list grouping, order and empty states](../../apps/frontend/src/components/activities/ActivityList.test.tsx)

## Acceptance criteria

- **Internal activities**, **All-projects activities** and **Project-specific activities** appear in that order. Internal and all-projects lists sort by name. Project-specific activities group by displayed client name and then displayed project name, with activities sorted by name within a project. Unresolved references use **Unavailable client** or **Unavailable project**, after named groups at the corresponding level. Archived activities and work hidden by archived parents are excluded from the active list.
- An empty section shows the matching **No internal activities yet.**, **No all-projects activities yet.** or **No project-specific activities yet.** message. With planning write access, **Add activity** opens the [create form](US-ACT-01-add-activity.md).
- Selecting a palette result opens the complete catalogue and focuses that active row. A malformed bookmark or an ID with no active row opens the catalogue without moving focus to an activity row.

## User flow

```mermaid
flowchart TD
  PAGE["Open Activities from the menu or select an activity from the command palette"] --> SECTIONS["Browse Internal, All-projects and Project-specific activity sections"]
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
  MODEL --> SECTIONS["ActivitySections renders groups and their own empty states"]
  SECTIONS -->|Selected ID is mounted| FOCUS["ActivityRows sets the row ref and ActivityList focuses it"]
  SECTIONS -->|No mounted match| STAY["Keep the complete catalogue without activity-row focus"]
  SECTIONS --> ACCESS["ListPage and EntityRows expose management controls only when useCanEdit allows"]
```

**Code references:** [ActivityRoute](../../apps/frontend/src/router.tsx#L136) · [ActivityRows](../../apps/frontend/src/components/activities/ActivityList.tsx#L34) · [ActivitySections](../../apps/frontend/src/components/activities/ActivityList.tsx#L121) · [ActivityList](../../apps/frontend/src/components/activities/ActivityList.tsx#L167) · [buildActivityListModel](../../apps/frontend/src/components/activities/activityListModel.ts#L85) · [List controls](../../apps/frontend/src/components/common/crudButtons.tsx)
