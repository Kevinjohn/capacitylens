# US-RES-06 — Use fixed resource working hours

As an Editor, I want capacity to use fixed Full day, Half day and Not working values so that each working day contributes its defined capacity.

**Status:** Current — resource forms use fixed capacity through working-day choices; the legacy hours field is not editable.
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource or person row → Edit
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx)

## Acceptance criteria

- No **Working hours / day** field appears in person forms, and the resource list shows no hours-per-day text.
- **Full day** represents 8 hours, **Half day** 4 hours and **Not working** 0 hours. New people receive 8 in the compatibility field. Editing a person preserves their stored legacy number, such as 6. Schedule capacity uses the fixed weekday values separately.

## User flow

```mermaid
flowchart TD
  A["Add or edit person"] --> B["Choose Full day, Half day or Not working"] --> C["Save working pattern"]
  B -->|Cancel| Z["Close the form"]
  C -->|Saved| D["Schedule uses fixed 8, 4 or 0 hour capacity"]
  D --> E["Resource list omits hours-per-day text"]
  C -->|invalid fields| Field["Correct the marked fields"]
  C -->|Refused or unconfirmed| ERR["Open draft shows the error. Check planning status before retrying"]
  C -->|Cancel while saving| Z
  C -->|stale opening row| Reopen["Reopen on the latest row"]
  C -->|unchanged edit| Z
  C -->|create blocked| Hold["Keep the form open"]
```
