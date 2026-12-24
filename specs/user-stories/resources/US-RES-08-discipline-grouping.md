# US-RES-08 — Group a resource under a discipline

As an Editor, I want to assign or change a resource’s discipline so that schedule grouping reflects the team.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource, Add placeholder (when enabled) or Edit on either kind → Discipline
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx) · [selectors.ts](../../../apps/frontend/src/store/selectors.ts)

## Acceptance criteria

- **Discipline** appears when **Use disciplines** is enabled and there is an active option. The picker lists active disciplines and prefills the existing assignment. On a new or unassigned draft, **— None —** is a blank placeholder. Once assigned, the ordinary form offers another discipline as the way to change it. A hidden picker preserves the opening assignment.
- With disciplines enabled, an accepted assignment places the person or placeholder under its discipline on Schedule. Rows without a resolved discipline use the fallback band. When an active Supplementary person exists, fallback resource rows group by engagement.
- The API accepts a nullable discipline ID and validates any supplied reference against the company.

## User flow

```mermaid
flowchart TD
  A["Add or edit a person or enabled placeholder"] --> B{"Discipline picker available?"}
  B -->|Yes| C["Choose an active discipline or leave an unassigned draft blank"]
  B -->|No| PRESERVE["Existing assignment stays as it was"]
  C --> D["Save"]
  PRESERVE --> D
  D -->|Acknowledged| E["Schedule uses the assigned discipline or the applicable fallback group"]
  A -->|Cancel| Z["Close the form"]
  D -->|invalid fields| Field["Correct the marked fields"]
  D -->|Refused or unconfirmed| ERR["Open draft shows the error. Check planning status before retrying"]
  D -->|Cancel while saving| Z
  D -->|stale opening row| Reopen["Reopen on the latest row"]
  D -->|unchanged edit| Z
  D -->|create blocked| Hold["Keep the form open"]
```
