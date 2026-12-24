# US-PRJ-02 — Edit a project

As an Editor, I want to edit a project’s name, client and colour so that its updated details appear throughout the schedule.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Projects screen → project row → Edit
**Documentation:** [Guide](../../docs/using/projects.md)
**Source:** [ProjectList.tsx](../../../apps/frontend/src/components/projects/ProjectList.tsx) · [ProjectForm.tsx](../../../apps/frontend/src/components/projects/ProjectForm.tsx)

## Acceptance criteria

| Field         | Control         | Required/default/conditions                                                                                                                                                        |
| ------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Client        | Picker          | Required; prefilled with current client. Internal first, then active clients by name. A supplied archived or missing reference appears as a disabled fallback.                     |
| Name          | Text field      | Required; current value prefilled; disabled for non-Owners when the project uses a code name; at least 2 letters or digits; up to 100 characters after normalization               |
| Use code name | Switch          | Owner only; current value prefilled                                                                                                                                                |
| Code name     | Text field      | Owner only; shown and required when Use code name is on; prefilled with the current code name when present; at least 2 letters or digits; up to 100 characters after normalization |
| Colour        | Preset swatches | Current colour preselected; hidden when the client is Internal                                                                                                                     |

- The fields and **Save** are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- Projects for Internal display neutral grey. The stored preset swatch is retained.
- Members with ordinary edit access see a disabled quoted Name on a private project. A 99- or 100-character code name makes the quoted Name exceed the form limit and blocks ordinary edits before dispatch. See [Decision gaps](../GAPS.md).

## User flow

```mermaid
flowchart TD
  Open["Open Edit project"] --> Form["Change the permitted fields"]
  Form -->|Footer Cancel| Close["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Save["Check inputs and opening values"]
  Save -->|invalid| Field["Read the field error and keep the draft"]
  Save -->|quoted private name exceeds limit| Protected["See error on the disabled Name field"]
  Save -->|stale| Reopen["Reopen the form to edit current values"]
  Save -->|unchanged| Same["Close with saved values unchanged"]
  Save -->|accepted| Done["See the projected update"]
  Save -->|refused| Error["See the error and keep the draft"]
  Save -->|unconfirmed| Unknown["Check whether the change saved before trying again"]
```
