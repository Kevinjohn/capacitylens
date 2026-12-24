# US-CLI-01 — Add a client

As an Editor, I want to add a client with a name and preset colour so that projects can belong to it.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Clients screen → Add client
**Documentation:** [Clients and projects guide](../../docs/using/projects.md)
**Source:** [ClientList.tsx](../../../apps/frontend/src/components/clients/ClientList.tsx) · [ClientForm.tsx](../../../apps/frontend/src/components/clients/ClientForm.tsx)

## Acceptance criteria

| Field         | Control         | Required/default/conditions                                                                                                                      |
| ------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Name          | Text field      | Required; initially blank; at least 2 letters or digits; up to 100 characters after normalization                                                |
| Use code name | Switch          | Owner only; off by default                                                                                                                       |
| Code name     | Text field      | Owner only; shown and required when Use code name is on; initially blank; at least 2 letters or digits; up to 100 characters after normalization |
| Colour        | Preset swatches | Defaults to client colour #2d75da                                                                                                                |

- The fields and **Save** are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.

## User flow

```mermaid
flowchart TD
  Open["Open Add client"] --> Form["Fill in the required fields"]
  Form -->|Footer Cancel| Close["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Save["Check inputs and submit"]
  Save -->|invalid| Field["Correct the marked field"]
  Save -->|blocked| Remain["Keep the form open"]
  Save -->|accepted| Done["Client appears in the active list"]
  Save -->|refused| Error["See the error and keep the draft"]
  Save -->|unconfirmed| Unknown["Check whether the change saved before trying again"]
```
