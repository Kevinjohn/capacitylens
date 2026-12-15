# US-DIS-01 — Add a discipline

As an Editor, I want to add a named, coloured discipline so that resources can be grouped on the schedule.

**Status:** Current
**Access:** Editor, Admin or Owner. **Use disciplines** must be enabled to reach the page.
**Entry:** Disciplines screen → Add discipline
**Documentation:** [Guide](../../docs/using/disciplines.md)
**Source:** [DisciplineList.tsx](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx) · [DisciplineForm.tsx](../../../apps/frontend/src/components/disciplines/DisciplineForm.tsx)

## Acceptance criteria

| Field  | Control         | Required/default/conditions                                                                       |
| ------ | --------------- | ------------------------------------------------------------------------------------------------- |
| Name   | Text field      | Required; initially blank; at least 2 letters or digits; up to 100 characters after normalization |
| Colour | Preset swatches | Defaults to discipline colour #2d75da                                                             |

- The fields and **Save** are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- An accepted add appears alphabetically in Disciplines. Its Schedule group appears when it has eligible rows.

## User flow

```mermaid
flowchart TD
  Open["Open Add discipline"] --> Form["Fill in the required fields"]
  Form -->|Footer Cancel| Close["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Save["Check inputs and submit"]
  Save -->|invalid| Field["Correct the marked field"]
  Save -->|blocked| Remain["Keep the form open"]
  Save -->|accepted| Done["Discipline appears alphabetically; group shows when eligible rows exist"]
  Save -->|refused| Error["See the error and keep the draft"]
  Save -->|unconfirmed| Unknown["Check whether the change saved before trying again"]
```

## Code flow

```mermaid
flowchart TD
  Open["DisciplineList opens DisciplineForm from Add discipline or the empty-state action"] --> Action{"Form action"}
  Action -->|Footer Cancel| Close["Dismiss form; useFormLifetimeClose guards late effects"]
  Action -->|Save| Prepare["useEditSubmit prepares and validates draft"]
  Prepare -->|invalid| Field["Show field error; keep draft"]
  Prepare -->|valid| Send["addDiscipline → buildCatalogueCreate → catalogue.create"]
  Send -->|blocked| OpenForm["Keep form open"]
  Send --> Commit["CatalogueIntentService.save checks scoped fields and writes via the planning transaction"]
  Commit -->|accepted receipt| Done["Close form; render current projection"]
  Commit -->|refused or unconfirmed| Error["Show error through useEditSubmit"]
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers access, refusal, receipt reconciliation and refresh. A blocked create keeps the form open. An already dispatched write can still settle if the form unmounts. Use disciplines gates the page. The server assigns one past the highest order returned, as traced in [US-DIS-04](US-DIS-04-sort-order.md).

**Code references:**

- [DisciplineList](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx#L34)
- [DisciplineForm](../../../apps/frontend/src/components/disciplines/DisciplineForm.tsx#L21)
- [useEditSubmit](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44)
- [FormButtons](../../../apps/frontend/src/components/common/FormButtons.tsx#L17)
- [typed planning actions](../../../apps/frontend/src/store/typedPlanningActions.ts#L173)
- [catalogue intent builder](../../../apps/frontend/src/data/planning/planningIntents.ts#L438)
- [CatalogueIntentService.save](../../../apps/backend/app/services/planning/handlers/catalogue_intent_service.ts#L36)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
