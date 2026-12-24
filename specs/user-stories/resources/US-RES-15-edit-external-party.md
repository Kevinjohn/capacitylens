# US-RES-15 — Edit an external party

As an Editor, I want to edit an external party’s company name and descriptor so that the team sees current collaborator details.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → External row → Edit
**Documentation:** [Resources guide](../../docs/using/resources.md#add-an-external-party)
**Source:** [ExternalResourceSection.tsx](../../../apps/frontend/src/components/resources/ExternalResourceSection.tsx) · [ExternalForm.tsx](../../../apps/frontend/src/components/external/ExternalForm.tsx)

## Acceptance criteria

| Field      | Control    | Required/default/conditions                                                                  |
| ---------- | ---------- | -------------------------------------------------------------------------------------------- |
| Company    | Text field | Required, prefilled with current company name, at least 2 letters or digits                  |
| Descriptor | Text field | Optional, prefilled with the saved descriptor or blank. Hint is **e.g. Print, Overflow dev** |

- **Show external resources** makes the row available for editing. Short text is normalized on submit and limited to 100 Unicode characters. Disallowed characters or an overlong value produce a field error.
- **Save** submits the form. Field failures and refused saves keep the open draft available. Save and the editors are disabled while a request is pending. **Cancel** closes the form and a save already sent can still finish. An unchanged draft can close without a mutation. If the row changed while open, close and reopen to reapply the edits.

## User flow

```mermaid
flowchart TD
  OPEN["Choose Edit in External"] --> DRAFT["Change Company or Descriptor"]
  DRAFT -->|Cancel| CLOSE["Close form"]
  DRAFT -->|Save| SAVE{"Save outcome"}
  SAVE -->|Invalid fields| FIELD["Form stays open with an error"]
  SAVE -->|Request refused or outcome unknown| ERROR["Open form reports a problem. Check planning status before retrying"]
  SAVE -->|Acknowledged| DONE["External row shows the accepted changes"]
  SAVE -->|Cancel while saving| CLOSE
  DONE -->|Planning refresh still outstanding| WAIT["Wait for the current planning read before another edit"]
  SAVE -->|Row changed| STALE["Close and reopen before trying again"]
  SAVE -->|Unchanged| CLOSE
```
