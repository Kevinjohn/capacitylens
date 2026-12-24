# US-RES-02 — Add a placeholder bound to a project

As an Editor, I want to add a placeholder bound to a project so that reserved capacity is visible before staffing.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Placeholders → Add placeholder
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx) · [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx)

## Acceptance criteria

| Field           | Control    | Required/default/conditions                                                                                                                                                  |
| --------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name (optional) | Text field | Optional, initially blank; when given, at least 2 letters or digits. An unnamed placeholder uses the placeholder display name                                                |
| Job title       | Text field | Optional, initially blank                                                                                                                                                    |
| Discipline      | Picker     | Optional, initially blank with **— None —**. Shown when disciplines are enabled and there is an active option. See [Discipline assignment](US-RES-08-discipline-grouping.md) |
| Bound project   | Picker     | Required. Starts at **— Select project —**. Options are active scoped projects labelled Client / Project using projected names                                               |

- **Show placeholders** enables the Placeholders section and **Add placeholder**. An acknowledged addition appears in the single Placeholders section, with its project binding retained. Opening Add from a selected group preserves that group on Cancel or Escape; after a successful save, the destination group is shown. Starting from All keeps All selected.
- A placeholder uses company working days. The form offers neither Engagement nor personal availability controls.
- Short text is normalized on submit and limited to 100 Unicode characters. Disallowed characters or an overlong value produce a field error.
- **Save** submits the form. Field failures and refused saves keep the open draft available. Save and the editors are disabled while a request is pending. **Cancel** closes the form and a save already sent can still finish.

## User flow

```mermaid
flowchart TD
  OPEN["Choose Add placeholder in Placeholders"] --> DRAFT["Enter optional name and job title and choose Bound project"]
  DRAFT -->|Cancel| CLOSE["Close form and keep the selected group"]
  DRAFT -->|Save| SAVE{"Save outcome"}
  SAVE -->|Invalid fields| FIELD["Form stays open with an error"]
  SAVE -->|Request refused or outcome unknown| ERROR["Open form reports a problem. Check planning status before retrying"]
  SAVE -->|Acknowledged| DONE["Show the destination group when started from a selected group; otherwise keep All. The placeholder appears in Placeholders"]
  SAVE -->|Cancel while saving| CLOSE
  DONE -->|Planning refresh still outstanding| WAIT["Wait for the current planning read before another edit"]
  SAVE -->|Create blocked| OPENFORM["Form stays open"]
```
