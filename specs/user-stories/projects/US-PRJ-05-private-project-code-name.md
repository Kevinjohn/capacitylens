# US-PRJ-05 — Mark a project private with a code name

As an Owner, I want to set a project code name so that non-Owners see the safe name while Owners retain the real name.

**Status:** Current
**Access:** Editor and above for ordinary fields; Owner only for privacy and code-name fields
**Entry:** Projects screen → Add project, or project row → Edit (Owner)
**Documentation:** [Guide](../../docs/using/projects.md)
**Source:** [ProjectList.tsx](../../../apps/frontend/src/components/projects/ProjectList.tsx) · [ProjectForm.tsx](../../../apps/frontend/src/components/projects/ProjectForm.tsx)

## Acceptance criteria

| Field         | Control    | Required/default/conditions                                                                                                                                                                                      |
| ------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name          | Text field | Required, at least 2 letters or digits, up to 100 characters after normalization. Blank on Add and prefilled with the real name for the Owner on Edit. Non-Owners see a disabled quoted Name on private records. |
| Use code name | Switch     | Owner only. Off on Add and prefilled on Edit.                                                                                                                                                                    |
| Code name     | Text field | Owner only. Shown and required when the switch is on. At least 2 letters or digits, up to 100 characters after normalization, initially blank on Add and prefilled with the current code name on Edit.           |

- The other form fields follow [add project](US-PRJ-01-add-project.md) or [edit project](US-PRJ-02-edit-project.md).
- Turning the switch off and saving an existing private project clears the code name. After an accepted save, the Owner sees the real name. Other roles see the quoted code name for a private project and its real name when public.
- The fields and **Save** are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- A 99- or 100-character code name can block the ordinary non-Owner form edit described in [edit project](US-PRJ-02-edit-project.md).

## User flow

```mermaid
flowchart TD
  Entry["Owner opens Add or Edit project"] --> Form["Turn on Use code name and enter Code name, or turn it off to clear it"]
  Form -->|Footer Cancel| Closed["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Save["Check the fields"]
  Save -->|invalid or stale| Field["Correct the field or reopen a stale edit"]
  Save -->|accepted| Done["See the current real or projected name under each role"]
  Save -->|refused| Error["See the error and keep the draft"]
  Save -->|unconfirmed| Unknown["Check whether the change saved before trying again"]
```
