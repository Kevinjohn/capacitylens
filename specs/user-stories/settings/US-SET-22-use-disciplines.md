# US-SET-22 — Enable disciplines

As a company Editor, I want to enable disciplines so that people can be grouped by their work area.

**Status:** Current
**Access:** Owner, Admin and Editor can change the setting. Viewer can read it.
**Entry:** Settings → Scheduling features → Use disciplines
**Documentation:** [Settings](../../docs/using/settings.md#scheduling-features)
**Source:** [SettingsSchedulingSection.tsx](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx)

## Acceptance criteria

| Field           | Control | Required/default/conditions                                                                                                                  |
| --------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Use disciplines | Switch  | Company-wide and read-only for Viewers. Off in a new company, on in the demo and on if the stored value is absent. Hiding preserves records. |

## User flow

```mermaid
flowchart TD
A["Open Settings: Use disciplines"] --> B["Choose the company setting"]
B --> C{"Change accepted?"}
C -->|yes| D["Show or hide discipline grouping"]
C -->|no or uncertain| E["Read the visible error and resolve it before continuing"]
```
