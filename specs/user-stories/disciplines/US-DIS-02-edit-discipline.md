# US-DIS-02 — Edit a discipline

As an Editor, I want to edit a discipline name or colour so that schedule group labels stay current.

**Status:** Current
**Access:** Editor, Admin or Owner. **Use disciplines** must be enabled to reach the page.
**Entry:** Disciplines screen → discipline row → Edit
**Documentation:** [Guide](../../docs/using/disciplines.md)
**Source:** [DisciplineList.tsx](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx) · [DisciplineForm.tsx](../../../apps/frontend/src/components/disciplines/DisciplineForm.tsx)

## Acceptance criteria

| Field  | Control         | Required/default/conditions                                                                               |
| ------ | --------------- | --------------------------------------------------------------------------------------------------------- |
| Name   | Text field      | Required; current value prefilled; at least 2 letters or digits; up to 100 characters after normalization |
| Colour | Preset swatches | Stored colour preselected, or the default discipline colour if the stored colour is unset                 |

- The fields and **Save** are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- An accepted edit preserves the stored order.

## User flow

```mermaid
flowchart TD
  Open["Open Edit discipline"] --> Form["Change the permitted fields"]
  Form -->|Footer Cancel| Close["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Save["Check inputs and opening values"]
  Save -->|invalid| Field["Read the field error and keep the draft"]
  Save -->|stale| Reopen["Reopen the form to edit current values"]
  Save -->|unchanged| Same["Close with saved values unchanged"]
  Save -->|accepted| Done["See the projected update"]
  Save -->|refused| Error["See the error and keep the draft"]
  Save -->|unconfirmed| Unknown["Check whether the change saved before trying again"]
```

## Code flow

```mermaid
flowchart TD
  Open["DisciplineList opens DisciplineForm from Edit"] --> Action{"Form action"}
  Action -->|Footer Cancel| Close["Dismiss form; useFormLifetimeClose guards late effects"]
  Action -->|Save| Prepare["useEditSubmit runs prepareSave and checks opening updatedAt"]
  Prepare -->|invalid| Field["Mark field; retain draft"]
  Prepare -->|stale| Stale["Ask member to reopen the form"]
  Prepare -->|current| Diff["updateDiscipline → buildCatalogueUpdate"]
  Diff -->|unchanged| Close
  Diff -->|changes| Send["Send catalogue.update with opening updatedAt"]
  Send --> Commit["CatalogueIntentService.save validates scoped fields and writes in planning transaction"]
  Commit -->|accepted receipt| Done["Close and show updated discipline; preserve sortOrder"]
  Commit -->|refused or unconfirmed| Reply["useEditSubmit keeps the draft with error"]
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers access, refusal, receipt reconciliation and refresh. An already dispatched write can still settle if the form unmounts.

**Code references:**

- [DisciplineList](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx#L73)
- [DisciplineForm](../../../apps/frontend/src/components/disciplines/DisciplineForm.tsx#L21)
- [useEditSubmit](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44)
- [FormButtons](../../../apps/frontend/src/components/common/FormButtons.tsx#L17)
- [typed planning actions](../../../apps/frontend/src/store/typedPlanningActions.ts#L175)
- [catalogue intent builder](../../../apps/frontend/src/data/planning/planningIntents.ts#L460)
- [CatalogueIntentService.save](../../../apps/backend/app/services/planning/handlers/catalogue_intent_service.ts#L36)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
