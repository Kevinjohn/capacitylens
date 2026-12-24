# US-SET-15 — Set company working days

As a company Editor, I want to set company working days so that capacity reflects our shared work week.

**Status:** Current
**Access:** Owner, Admin and Editor can change the setting. Viewer can read it.
**Entry:** Settings → Company setup → Company-wide working days
**Documentation:** [Settings](../../docs/using/settings.md#company-setup)
**Source:** [SettingsWorkingDaysSection.tsx](../../../apps/frontend/src/components/settings/SettingsWorkingDaysSection.tsx)

## Acceptance criteria

| Field   | Control            | Required/default/conditions                                                                                                                                                                                                |
| ------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mon–Sun | Weekday checkboxes | Short weekday labels with full accessible names, ordered by the company week start. Selects stored days or the first five days of the company week (Mon–Fri by default), with at least one checked. Read-only for Viewers. |

- A change saves immediately and shows a notice on refusal. Existing booking dates stay in place when capacity is recalculated.
- A changed day shows at once while its save is unanswered, so several quick changes are all saved.

## User flow

```mermaid
flowchart TD
A["Open Settings: Company-wide working days"] --> B["Choose the company setting"]
B --> C{"Change accepted?"}
C -->|yes| D["Recalculate capacity while keeping booking dates"]
C -->|no or uncertain| E["Read the visible error and resolve it before continuing"]
```
