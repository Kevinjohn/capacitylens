# US-SET-17 — Choose the date format

As a company Editor, I want to choose the date format so that planning dates are readable consistently by the team.

**Status:** Current
**Access:** Owner, Admin and Editor can change the setting. Viewer can read it.
**Entry:** Settings → Company setup → Date format
**Documentation:** [Settings](../../docs/using/settings.md#company-setup)
**Source:** [SettingsDateFormatSection.tsx](../../../apps/frontend/src/components/settings/SettingsDateFormatSection.tsx)

## Acceptance criteria

| Field       | Control           | Required/default/conditions                                                                                            |
| ----------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Date format | Segmented control | Company-wide; **9 Sep** by default, with **9th Sep**, **Sep 9** and **Sep 9th** also available. Read-only for Viewers. |

## User flow

```mermaid
flowchart TD
A["Open Settings: Date format"] --> B["Choose the company setting"]
B --> C{"Change accepted?"}
C -->|yes| D["Show planning dates in the selected format"]
C -->|no or uncertain| E["Read the visible error and resolve it before continuing"]
```
