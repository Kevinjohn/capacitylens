# US-DAT-03 — Keep imported data outside undo history

As an Owner, I want imports to stay outside undo history so that an accidental undo cannot replace imported company data.

**Status:** Current
**Access:** Owner
**Entry:** After import → Undo/Redo
**Documentation:** [Settings](https://kevinjohn.github.io/capacitylens/using/settings.html#beta-import-contract)
**Source:** [ImportExport.tsx](../../../apps/frontend/src/components/ImportExport.tsx)

## Acceptance criteria

- A changed import clears this page’s Undo/Redo history when the replacement revision is accepted. Undo and Redo are unavailable after the app reads the replacement, so neither can reverse it or reach earlier changes. An unchanged import spends the confirmation while retaining the prior revision and history.

## User flow

```mermaid
flowchart TD
  import["Confirm and finish import"] -->|Changed| replace["See replacement data after the follow-up read"]
  replace --> undo["Undo and Redo are unavailable"]
  import -->|Unchanged| same["Keep the available history"]
```
