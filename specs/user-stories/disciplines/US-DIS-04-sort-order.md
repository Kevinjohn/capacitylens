# US-DIS-04 — Disciplines use a predictable order on each surface

As an Editor, I want disciplines ordered for easy browsing so that the management, grouping and pickers each have a predictable order.

**Status:** Current
**Access:** Viewer, Editor, Admin or Owner
**Entry:** Disciplines list, Schedule and Overview groups, Schedule filter and Resources form
**Documentation:** [Guide](../../docs/using/disciplines.md)
**Source:** [DisciplineList.tsx](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx) · [selectors.ts](../../../apps/frontend/src/store/selectors.ts)

## Acceptance criteria

- The [Disciplines management list](US-DIS-05-browse-disciplines.md) is ordered by name.
- Add discipline has no Sort order field. The server assigns a new discipline order zero in an empty company and otherwise one past the highest order in the write snapshot, including retained deleted disciplines.
- Schedule and Overview groups and the Schedule discipline filter use stored order where available. The filter can include disciplines with no visible Schedule row. The Resources form lists disciplines in the order of the active company records it receives.

## User flow

```mermaid
flowchart TD
  List["Open Disciplines while Use disciplines is enabled"] --> Alphabetical["Browse disciplines in name order"]
  Schedule["Inspect Schedule or Overview discipline groups"] --> Stored["Browse eligible groups by stored order"]
  Filter["Open the Schedule discipline filter"] --> Stored
  Resources["Open the Resources form discipline picker"] --> Choices["See choices in received order"]
  Add["Add a discipline"] --> Assigned["Save assigns its stored order automatically"]
```

## Code flow

```mermaid
flowchart TD
  READ["Scoped company data contains saved disciplines"] --> PAGE{"DisciplineRoute sees Use disciplines enabled?"}
  PAGE -->|No| REDIRECT["Redirect Disciplines page to Schedule"]
  PAGE -->|Yes| LIST["DisciplineList reads active data and sorts byName"]
  READ --> SCHEDULE{"buildSchedulerModel sees disciplinesEnabled?"}
  SCHEDULE -->|No| FALLBACK["buildResourceGroups uses resource or engagement grouping"]
  SCHEDULE -->|Yes| GROUP["buildDisciplineGroups uses compareByDisciplineOrder"]
  GROUP --> VISIBLE["buildSchedulerModel drops groups without eligible rows"]
  READ --> OPTIONS["buildFilterOptions orders discipline choices, including eligible empty groups"]
  READ --> Overview["buildCapacityOverviewModel orders discipline groups with compareByDisciplineOrder"]
  READ --> Resources["ResourceForm maps the supplied discipline array to picker options"]
  CREATE["resolveNextDisciplineSortOrder starts at zero and takes one past the highest order in the company snapshot"] --> READ
```

The read surfaces are available to company readers under their settings gates. DisciplineList write controls require edit authority. Schedule and Overview grouping use stored `sortOrder`, then name and id. The Resources picker maps the active records directly. Its source query has no explicit sort-order clause. The filter picker can include a discipline with zero visible scheduled rows when the picker is available.

**Code references:** [DisciplineList.tsx](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx#L18) · [DisciplineForm.tsx](../../../apps/frontend/src/components/disciplines/DisciplineForm.tsx#L44) · [router.tsx](../../../apps/frontend/src/router.tsx#L106) · [displayOrder.ts](../../../apps/frontend/src/lib/displayOrder.ts#L116) · [selectors.ts](../../../apps/frontend/src/store/selectors.ts#L129) · [selectors.ts](../../../apps/frontend/src/store/selectors.ts#L147) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L208) · [toolbarFilterOptions.ts](../../../apps/frontend/src/components/scheduler/toolbarFilterOptions.ts#L16) · [Overview discipline groups](../../../apps/frontend/src/components/capacity-overview/capacityOverviewModel.ts#L145) · [Resources form](../../../apps/frontend/src/components/resources/ResourceForm.tsx#L79) · [Active discipline query](../../../apps/backend/app/services/state_repository_service.ts#L134) · [entity_write_service.ts](../../../apps/backend/app/services/planning/entity_write_service.ts#L58)
