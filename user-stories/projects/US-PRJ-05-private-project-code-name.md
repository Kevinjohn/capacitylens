# US-PRJ-05 — Mark a project private with a code name

As an Owner, I want to set a project code name so that non-Owners see the safe name while Owners retain the real name.

**Status:** Current
**Access:** Editor and above for ordinary fields; Owner only for privacy and code-name fields
**Entry:** Projects screen → project row → Edit (Owner only for private fields)
**Documentation:** [Guide](../../docs-src/using/projects.md)
**Source:** [ProjectList.tsx](../../apps/frontend/src/components/projects/ProjectList.tsx) · [ProjectForm.tsx](../../apps/frontend/src/components/projects/ProjectForm.tsx)

## Acceptance criteria

| Field         | Control         | Required/default/conditions                                          |
| ------------- | --------------- | -------------------------------------------------------------------- |
| Client        | Picker          | Required; Internal first, then active clients by name                |
| Name          | Text field      | Required; read-only for non-Owners when the project uses a code name |
| Use code name | Switch          | Owner only; current value prefilled                                  |
| Code name     | Text field      | Owner only; shown and required when Use code name is on              |
| Colour        | Preset swatches | Current colour preselected; hidden when the client is Internal       |

- **Save** updates the real name or code name. Non-Owners continue to see the code name. Missing code name keeps the form open with an error. **Cancel** closes without saving.

## User flow

```mermaid
flowchart TD
  A["Projects screen"] --> B["Owner edits project"] --> C["Turn on Use code name"] --> D["Enter Code name"]
  B --> Z["Cancel closes without saving"]
  D -->|Save valid| E["Owner sees real name; other roles see code name"]
  D -->|blank or invalid| F["Form stays open with error"]
  C --> G["Turn privacy off and Save"] --> H["Code name is removed"]
```

## Code flow

```mermaid
flowchart TD
  OPEN["ProjectList opens ProjectForm through Add or Edit"] --> AUTH{"usePrivateNameFields.canManagePrivacy?"}
  AUTH -->|No| OMIT["Privacy controls omitted. A private name field is protected"]
  AUTH -->|Owner| DRAFT["PrivateNameFields edits Use code name and conditional Code name"]
  DRAFT --> ACTION{"Form action"}
  ACTION -->|Cancel| CLOSE["Close with unsaved draft discarded"]
  ACTION -->|Save| FORM{"useEditSubmit → prepareProjectSave and parsePrivacyPatch"}
  FORM -->|Invalid or stale| ERROR["Keep draft with error. Reopen stale edit"]
  FORM -->|Create| CREATE["addProject sends catalogue.create. No restoration trigger"]
  FORM -->|Edit| DIFF{"updateProject → buildCatalogueUpdate emits a diff?"}
  DIFF -->|No| CLOSE
  DIFF -->|Yes| UPDATE["Send catalogue.update with opening updatedAt"]
  CREATE --> SERVER{"mutatePlanning checks planning access, revision, restricted fields and row validity"}
  UPDATE --> SERVER
  SERVER -->|Refused| ERROR
  SERVER -->|Valid| TRIGGER{"isRestorationInvalidated finds an actual privacy change on the existing row?"}
  TRIGGER -->|No| COMMIT["Commit row changes, revision and audit. Return role-projected receipt"]
  TRIGGER -->|Yes, no pending items| DISCARD["Discard pending groups. Commit without previous history"]
  TRIGGER -->|Yes, pending items| PROMPT{"Rollback attempt. Planning cache asks for counted consent"}
  PROMPT -->|Cancel| KEEP["Keep unsaved draft"]
  PROMPT -->|Save change| RETRY{"Retry original attempt with confirmedRestorationCount"}
  RETRY -->|Count or revision changed, or refused| ERROR
  RETRY -->|Accepted| DISCARD
  DISCARD --> COMMIT
  COMMIT --> DONE["acceptReceipt refreshes planning and the form closes"]
```

Owner has the private-name controls. Editor and Admin retain ordinary edit access, and Viewer and view-as-member lack planning writes. The server independently checks both planning and private-name authority. Clearing Use code name sends a privacy reset for an existing private row. `projectStateForReader` exposes a quoted code name as the projected name to non-Owners for private rows, and the real name for public rows. A stale revision refreshes planning before the next attempt.

**Code references:** [ProjectList.tsx](../../apps/frontend/src/components/projects/ProjectList.tsx#L53) · [ProjectForm.tsx](../../apps/frontend/src/components/projects/ProjectForm.tsx#L151) · [Write controls](../../apps/frontend/src/components/common/crudButtons.tsx#L7) · [Cancel button](../../apps/frontend/src/components/common/FormButtons.tsx#L17) · [useEditSubmit.ts](../../apps/frontend/src/hooks/useEditSubmit.ts#L44) · [Row checks](../../apps/backend/app/services/planning/entity_write_service.ts#L88) · [typedPlanningActions.ts](../../apps/frontend/src/store/typedPlanningActions.ts#L185) · [planningIntents.ts](../../apps/frontend/src/data/planning/planningIntents.ts#L462) · [usePrivateNameFields.ts](../../apps/frontend/src/components/common/usePrivateNameFields.ts#L27) · [restricted_fields.ts](../../apps/backend/app/services/planning/restricted_fields.ts#L21) · [mutation_changes.ts](../../apps/backend/app/services/planning/mutation_changes.ts#L74) · [Confirmation retry](../../apps/frontend/src/data/planning/planningCache.ts#L416) · [Role projection](../../apps/backend/app/services/planning/state_projection.ts#L10) · [sendPlanningIntent](../../apps/frontend/src/store/slices/planningSessionSlice.ts#L139) · [Planning transport](../../apps/frontend/src/data/planning/planningTransport.ts#L64) · [Planning route](../../apps/backend/start/routes/planning.ts#L15) · [Mutation controller](../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../apps/backend/app/services/planning_service.ts#L233) · [Company write authority](../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../apps/frontend/src/data/planning/planningCache.ts#L465) · [restoration_pending_groups.spec.ts](../../apps/backend/tests/functional/planning/restoration_pending_batches.spec.ts#L30)
