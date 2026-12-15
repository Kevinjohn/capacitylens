# US-CLI-04 — The built-in "Internal" client

As an Editor, I want Internal work to have a built-in client grouping so that project-less work can be filtered alongside Internal projects.

**Status:** Current
**Access:** Editors and above manage projects and activities; all roles can view and filter Internal work
**Entry:** Projects screen → Client picker; Activities screen → Internal kind; Schedule → Filter by client
**Documentation:** [Clients and projects guide](../../docs/using/projects.md)
**Source:** [ClientList.tsx](../../../apps/frontend/src/components/clients/ClientList.tsx) · [ProjectForm.tsx](../../../apps/frontend/src/components/projects/ProjectForm.tsx) · [ActivityForm.tsx](../../../apps/frontend/src/components/activities/ActivityForm.tsx)

## Acceptance criteria

- The built-in **Internal** client is absent from Clients management.
- **Client** in Add/Edit project includes Internal; the Schedule **Filter by client** includes Internal.
- Choosing the **Internal** activity kind hides the Project picker and saves a projectless activity. The Schedule filter for **Internal** matches work on an Internal project and projectless allocations with a known activity, including unattributed All projects work.

## User flow

```mermaid
flowchart TD
  A["Clients management list"] --> B["Internal is not listed"]
  C["Add project"] --> D["Choose Internal in Client"]
  E["Add activity"] --> F["Choose Internal kind"] --> G["Save project-less activity"]
  H["Schedule"] --> I["Filter by client: Internal"]
```

## Code flow

```mermaid
flowchart TD
  FORM["Projects Add or Edit opens ProjectForm with active clients"] --> SELECT["ProjectForm pins builtin first and hides Colour for Internal selection"]
  SELECT --> SAVE["prepareProjectSave → addProject or updateProject → catalogue mutation"]
  SAVE --> PROJECT["resolveProjectColor uses neutral colour for Internal project"]
  ACTIVITY["ActivityFields: choose Internal"] --> SCOPE["changeKind clears Project and phase"]
  SCOPE --> ACTSAVE["ActivityForm Save follows US-ACT-01"]
  SCHEDULE["Schedule Show filters mounts SchedulerToolbarFilters"] --> OPTIONS["buildFilterOptions pins Internal before other projected client names"]
  OPTIONS --> CHOOSE["Filter by client → setToolbarFilters → setFilters"]
  CHOOSE --> MATCH["createWorkVisibility matches buildAllocationAttribution"]
  MATCH --> WORK["Use effective project's client or Internal for projectless work on a known activity"]
  CLIENTS["ClientList excludes builtin from management"]
  API["Direct client update, archive or restore request"] --> REFUSE["assertEntityDomain or transitionLifecycle refuses changing the built-in row"]
```

Owner, Admin and Editor can choose the client on project writes. Every Schedule reader can filter the role-projected data locally. The project save uses `useEditSubmit` with its normal cancel, validation and conflict paths. Choosing All clients clears the schedule’s client and project filters. The Internal activity branch follows [Add an activity](../activities/US-ACT-01-add-activity.md) after the kind selection.

**Code references:** [ProjectList.tsx](../../../apps/frontend/src/components/projects/ProjectList.tsx#L84) · [ProjectForm client options](../../../apps/frontend/src/components/projects/ProjectForm.tsx#L59) · [prepareProjectSave](../../../apps/frontend/src/components/projects/ProjectForm.tsx#L151) · [ActivityForm kind change](../../../apps/frontend/src/components/activities/ActivityForm.tsx#L34) · [ClientList.tsx](../../../apps/frontend/src/components/clients/ClientList.tsx#L68) · [ClientForm.tsx](../../../apps/frontend/src/components/clients/ClientForm.tsx#L95) · [barColors.ts](../../../apps/frontend/src/lib/barColors.ts#L28) · [toolbarFilterOptions.ts](../../../apps/frontend/src/components/scheduler/toolbarFilterOptions.ts#L21) · [useToolbarSearch.ts](../../../apps/frontend/src/components/scheduler/useToolbarSearch.ts#L47) · [buildAllocationAttribution.ts](../../../apps/frontend/src/lib/buildAllocationAttribution.ts#L18) · [schedulerModelFilters.ts](../../../apps/frontend/src/components/scheduler/schedulerModelFilters.ts#L31) · [domain.ts](../../../apps/backend/app/services/planning/entity_validation/domain.ts#L67) · [planning_writer_service.ts](../../../apps/backend/app/services/planning/planning_writer_service.ts#L73) · [useEditSubmit.ts](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44) · [sendPlanningIntent](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L138) · [Planning transport](../../../apps/frontend/src/data/planning/planningTransport.ts#L41) · [Planning mutation route](../../../apps/backend/start/routes/planning.ts#L16) · [Mutation controller](../../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../../apps/backend/app/services/planning_service.ts#L233) · [Company write authority](../../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../../apps/frontend/src/data/planning/planningCache.ts#L465)
