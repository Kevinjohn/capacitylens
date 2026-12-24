# US-RES-07 — Studio or Supplementary engagement

As an Editor, I want to classify a person as Studio or Supplementary so that the roster groups them correctly.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource or person row → Edit → Engagement
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx)

## Acceptance criteria

| Field      | Control          | Required/default/conditions                                                                                        |
| ---------- | ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| Engagement | Segmented choice | People only. Studio or Supplementary. Defaults to Studio for new people and prefills the saved engagement on edit. |

- **Save** retains valid values; invalid values keep the form open with an error.

## User flow

```mermaid
flowchart TD
  A["Resources screen"] --> B["Add resource or edit a person"] --> C["Choose Studio or Supplementary"] --> D["Save"]
  D -->|Acknowledged| E["Roster grouping reflects engagement"]
  C -->|Cancel| Z["Close the form"]
  D -->|invalid fields| Field["Correct the marked fields"]
  D -->|Refused or unconfirmed| ERR["Open draft shows the error. Check planning status before retrying"]
  D -->|Cancel while saving| Z
  D -->|stale opening row| Reopen["Reopen on the latest row"]
  D -->|unchanged edit| Z
  D -->|create blocked| Hold["Keep the form open"]
```
