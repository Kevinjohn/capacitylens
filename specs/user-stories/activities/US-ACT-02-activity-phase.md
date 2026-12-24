# US-ACT-02 — Assign an activity to a phase (optional; resets on project change)

As an Editor, I want to assign a project activity to a phase so that its stage is clear.

**Status:** Hidden — phase selection is absent from the current activity form; existing phase data remains.
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Activities screen → No current control (hidden)
**Documentation:** [Guide](../../docs/using/activities.md)
**Source:** [ActivityList.tsx](../../../apps/frontend/src/components/activities/ActivityList.tsx) · [ActivityForm.tsx](../../../apps/frontend/src/components/activities/ActivityForm.tsx)

## Acceptance criteria

The following is the retained intended field, unavailable in the current UI.

| Field | Control | Required/default/conditions                                                                                  |
| ----- | ------- | ------------------------------------------------------------------------------------------------------------ |
| Phase | Picker  | Optional; the selected project's phases plus “— No phase —”. Changing Project resets this field to no phase. |

- Save records the chosen phase; an activity may also be saved without a phase.

## User flow

**Unavailable today:** The intended flow cannot be performed because the Activity form has no Phase picker. A name-only edit preserves the existing phase. Changing Project or leaving Project-specific clears the phase even if you return to the original Project and Kind before saving.

```mermaid
flowchart TD
  A["Activities screen"] --> B["Edit project activity"] --> C["Intended: choose a Phase"]
  C --> D["Unavailable: current form has no Phase picker"]
```

## Code flow

```mermaid
flowchart TD
  LIST["ActivityList opens ActivityForm through Add or Edit"] --> FIELDS["ActivityFields renders Name, Kind and conditional Project. Phase has no control"]
  FIELDS --> CHANGE{"Existing project-specific activity is edited through the normal form?"}
  CHANGE -->|Project unchanged and still Project-specific| KEEP["useActivityFields retains the stored phaseId"]
  CHANGE -->|Project changes or kind leaves Project-specific| CLEAR["changeProject or changeKind clears the local phase"]
  KEEP --> SAVE["prepareSave and buildCatalogueUpdate compare the resulting attribution with the opening row"]
  CLEAR --> SAVE
  SAVE -->|no diff| NOOP["useEditSubmit closes without an intent"]
  SAVE -->|changed edit| CHECK{"Planning transaction authorizes; writeEntity validates references"}
  CHECK -->|Valid| ROW["Persist activity and return role-projected receipt"]
  CHECK -->|Refused| ERROR["useEditSubmit keeps the draft and shows the error"]
  ROW -->|response unconfirmed| Refresh["Planning cache reads canonical state without replay"]
  CHANGE -->|Creating project-specific activity| NEW["prepareSave and buildCatalogueCreate submit phaseId as null"]
  NEW --> CHECK
  CHANGE -->|Creating Internal or All projects activity| PROJECTLESS["buildCatalogueCreate submits null projectId and phaseId"]
  PROJECTLESS --> CHECK
```

Owner, Admin and Editor can write planning data. Viewer and view-as-member lack write authority. Assigning a phase is unavailable in the list journey. Cancel discards local changes and a no-op edit sends no intent. The mutation API retains phase validation, including the stored-reference handling for an unchanged phase and project. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) traces write authority and response recovery.

**Code references:** [ActivityList.tsx](../../../apps/frontend/src/components/activities/ActivityList.tsx#L172) · [ActivityForm.tsx](../../../apps/frontend/src/components/activities/ActivityForm.tsx#L163) · [ActivityForm.tsx](../../../apps/frontend/src/components/activities/ActivityForm.tsx#L33) · [ActivityForm.tsx](../../../apps/frontend/src/components/activities/ActivityForm.tsx#L67) · [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L434) · [Planning entity validation](../../../apps/backend/app/services/planning/entity_validation/domain.ts) · [entity_write_service.ts](../../../apps/backend/app/services/planning/entity_write_service.ts#L110) · [sendPlanningIntent](../../../apps/frontend/src/store/slices/planningSessionSlice.ts) · [Planning transport](../../../apps/frontend/src/data/planning/planningTransport.ts#L40) · [Planning route](../../../apps/backend/start/routes/planning.ts#L17) · [Mutation controller](../../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../../apps/backend/app/services/planning_service.ts#L190) · [Company write authority](../../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../../apps/frontend/src/data/planning/planningCache.ts#L495)
