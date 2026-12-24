# US-CLI-02 — Edit a client

As an Editor, I want to edit a client name and colour so that the updated details appear wherever the client is shown.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Clients screen → client row → Edit
**Documentation:** [Clients and projects guide](../../docs/using/projects.md)
**Source:** [ClientList.tsx](../../../apps/frontend/src/components/clients/ClientList.tsx) · [ClientForm.tsx](../../../apps/frontend/src/components/clients/ClientForm.tsx)

## Acceptance criteria

| Field         | Control         | Required/default/conditions                                                                                                                                                        |
| ------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name          | Text field      | Required; current value prefilled; disabled for non-Owners when the client uses a code name; at least 2 letters or digits; up to 100 characters after normalization                |
| Use code name | Switch          | Owner only; current value prefilled                                                                                                                                                |
| Code name     | Text field      | Owner only; shown and required when Use code name is on; prefilled with the current code name when present; at least 2 letters or digits; up to 100 characters after normalization |
| Colour        | Preset swatches | Current colour preselected                                                                                                                                                         |

- The fields and **Save** are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- Members with ordinary edit access see a disabled quoted Name on a private client. A 99- or 100-character code name makes the quoted Name exceed the form limit and blocks ordinary edits before dispatch. See [Decision gaps](../GAPS.md).

## User flow

```mermaid
flowchart TD
  Open["Open Edit client"] --> Form["Change the permitted fields"]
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
