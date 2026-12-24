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
