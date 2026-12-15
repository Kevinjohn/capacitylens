# US-PRJ-01 — Add a project (must belong to a client)

As an Editor, I want to add a project under a client so that it can be scheduled and filtered.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Projects screen → Add project
**Documentation:** [Guide](../../docs/using/projects.md)
**Source:** [ProjectList.tsx](../../../apps/frontend/src/components/projects/ProjectList.tsx) · [ProjectForm.tsx](../../../apps/frontend/src/components/projects/ProjectForm.tsx)

## Acceptance criteria

| Field         | Control         | Required/default/conditions                                                                                                                      |
| ------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Client        | Picker          | Required; no default; Internal first, then active clients by name                                                                                |
| Name          | Text field      | Required; initially blank; at least 2 letters or digits; up to 100 characters after normalization                                                |
| Use code name | Switch          | Owner only; off by default                                                                                                                       |
| Code name     | Text field      | Owner only; shown and required when Use code name is on; initially blank; at least 2 letters or digits; up to 100 characters after normalization |
| Colour        | Preset swatches | Defaults to project colour #da2d92; hidden when the client is Internal                                                                           |

- The fields and **Save** are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- Projects for Internal display neutral grey. The stored preset swatch is retained.

## User flow

```mermaid
flowchart TD
  Open["Open Add project"] --> Form["Fill in the required fields"]
  Form -->|Footer Cancel| Close["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Save["Check inputs and submit"]
  Save -->|invalid| Field["Correct the marked field"]
  Save -->|blocked| Remain["Keep the form open"]
  Save -->|accepted| Done["Project appears in the active list"]
  Save -->|refused| Error["See the error and keep the draft"]
  Save -->|unconfirmed| Unknown["Check whether the change saved before trying again"]
```

## Code flow

```mermaid
flowchart TD
  Open["ProjectList opens ProjectForm from Add project or the empty-state action"] --> Action{"Form action"}
  Action -->|Footer Cancel| Close["Dismiss form; useFormLifetimeClose guards late effects"]
  Action -->|Save| Prepare["useEditSubmit prepares and validates draft"]
  Prepare -->|invalid| Field["Show field error; keep draft"]
  Prepare -->|valid| Send["addProject → buildCatalogueCreate → catalogue.create"]
  Send -->|blocked| OpenForm["Keep form open"]
  Send --> Commit["CatalogueIntentService.save checks scoped fields and writes via the planning transaction"]
  Commit -->|accepted receipt| Done["Close form; render current projection"]
  Commit -->|refused or unconfirmed| Error["Show error through useEditSubmit"]
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers access, refusal, receipt reconciliation and refresh. A blocked create keeps the form open. An already dispatched write can still settle if the form unmounts. The server checks private-name authority on create.

**Code references:**

- [ProjectList](../../../apps/frontend/src/components/projects/ProjectList.tsx#L151)
- [ProjectForm](../../../apps/frontend/src/components/projects/ProjectForm.tsx#L46)
- [useEditSubmit](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44)
- [FormButtons](../../../apps/frontend/src/components/common/FormButtons.tsx#L17)
- [typed planning actions](../../../apps/frontend/src/store/typedPlanningActions.ts#L181)
- [catalogue intent builder](../../../apps/frontend/src/data/planning/planningIntents.ts#L411)
- [CatalogueIntentService.save](../../../apps/backend/app/services/planning/handlers/catalogue_intent_service.ts#L36)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
- [Restricted fields](../../../apps/backend/app/services/planning/restricted_fields.ts#L21)
- [Private name fields](../../../apps/frontend/src/components/common/usePrivateNameFields.ts#L18)
- [Neutral Internal display](../../../apps/frontend/src/lib/barColors.ts)
