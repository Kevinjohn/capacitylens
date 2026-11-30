# US-ACT-01 — Add an activity (internal, all-projects, or project-specific)

As an Editor, I want to add an activity as Project-specific, Internal or All projects so that work is categorised correctly.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Activities screen → Add activity
**Documentation:** [Guide](../../docs-src/using/activities.md)
**Source:** [ActivityList.tsx](../../apps/frontend/src/components/activities/ActivityList.tsx) · [ActivityForm.tsx](../../apps/frontend/src/components/activities/ActivityForm.tsx)

## Acceptance criteria

| Field   | Control          | Required/default/conditions                                                                                                                        |
| ------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name    | Text field       | Required; initially blank; up to 100 characters after normalization                                                                                |
| Kind    | Segmented choice | Defaults to Project-specific; options in order: Internal, All projects, Project-specific                                                           |
| Project | Picker           | Shown and required for Project-specific. Offers active projects, labeled with the client where available. Changing to another kind clears Project. |

- **Save** and **Cancel** are disabled during a pending save. Before dispatch, **Cancel** discards the draft. Escape or clicking outside closes a clean form and warns if it has unsaved changes.

## User flow

```mermaid
flowchart TD
  Open["Open Add activity"] --> Form["Fill in the required fields"]
  Form -->|Cancel before sending| Close["Discard the draft"]
  Form -->|Save| Save["Check inputs and submit"]
  Save -->|invalid| Field["Correct the marked field"]
  Save -->|blocked| Remain["Keep the form open"]
  Save -->|accepted| Done["Activity appears in the matching kind section"]
  Save -->|refused| Error["See the error and keep the draft"]
  Save -->|unconfirmed| Unknown["Check whether the change saved before trying again"]
```

## Code flow

```mermaid
flowchart TD
  Open["ActivityList opens ActivityForm from Add activity"] --> Action{"Form action"}
  Action -->|Cancel before dispatch| Close["useFormLifetimeClose discards form draft"]
  Action -->|Save| Prepare["useEditSubmit prepares and validates draft"]
  Prepare -->|invalid| Field["Show field error; keep draft"]
  Prepare -->|valid| Send["addActivity → buildCatalogueCreate → catalogue.create"]
  Send -->|blocked| OpenForm["Keep form open"]
  Send --> Commit["CatalogueIntentService.save checks scoped fields and writes via the planning transaction"]
  Commit -->|accepted receipt| Done["Close form; render current projection"]
  Commit -->|refused or unconfirmed| Error["Show error through useEditSubmit"]
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers access, refusal, receipt reconciliation and refresh. A blocked create keeps the form open. An already dispatched write can still settle if the form unmounts. Project-specific starts with no Project or phase. The other kinds save both links as null.

**Code references:**

- [ActivityList](../../apps/frontend/src/components/activities/ActivityList.tsx#L217)
- [ActivityForm](../../apps/frontend/src/components/activities/ActivityForm.tsx#L34)
- [useEditSubmit](../../apps/frontend/src/hooks/useEditSubmit.ts#L44)
- [FormButtons](../../apps/frontend/src/components/common/FormButtons.tsx#L17)
- [typed planning actions](../../apps/frontend/src/store/typedPlanningActions.ts#L187)
- [catalogue intent builder](../../apps/frontend/src/data/planning/planningIntents.ts#L425)
- [CatalogueIntentService.save](../../apps/backend/app/services/planning/handlers/catalogue_intent_service.ts#L36)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
- [Project options](../../apps/frontend/src/components/common/projectOptions.ts#L25)
- [Retained references and placeholder validation](../../apps/backend/app/services/planning/entity_validation/domain.ts#L178)
