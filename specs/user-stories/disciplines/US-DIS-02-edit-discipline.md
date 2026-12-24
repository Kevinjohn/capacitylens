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
