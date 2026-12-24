# US-SET-24 — Show the Task field

As a company Editor, I want to show the Task field so that a booking can carry a short task description.

**Status:** Current
**Access:** Owner, Admin and Editor can change the setting. Viewer can read it.
**Entry:** Settings → Scheduling features → Show task field in schedule
**Documentation:** [Settings](../../docs/using/settings.md#scheduling-features)
**Source:** [SettingsSchedulingSection.tsx](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx)

## Acceptance criteria

| Field                       | Control | Required/default/conditions                                                                  |
| --------------------------- | ------- | -------------------------------------------------------------------------------------------- |
| Show task field in schedule | Switch  | Company-wide and read-only for Viewers. Off by default. Hiding preserves existing Task text. |

## User flow

```mermaid
flowchart TD
A["Open Settings: Show task field in schedule"] --> B["Choose the company setting"]
B --> C{"Change accepted?"}
C -->|yes| D["Show or hide the optional booking Task field"]
C -->|no or uncertain| E["Read the visible error and resolve it before continuing"]
```
