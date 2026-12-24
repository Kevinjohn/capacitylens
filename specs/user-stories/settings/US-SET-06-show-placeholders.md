# US-SET-06 — Show placeholders

As an Editor, I want to show or hide placeholders so that I can focus on the resources relevant to my plan.

**Status:** Current
**Access:** Editor and above; Viewers can read the setting.
**Entry:** Settings → Scheduling features → Show placeholders
**Documentation:** [Settings](../../docs/using/settings.md#scheduling-features)
**Source:** [SettingsSchedulingSection.tsx](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx)

## Acceptance criteria

| Field             | Control | Required/default/conditions                                                   |
| ----------------- | ------- | ----------------------------------------------------------------------------- |
| Show placeholders | Switch  | Off for new companies and when unset. Company-wide; hiding keeps the records. |

## User flow

```mermaid
flowchart TD
A["Open Settings: Show placeholders"] --> B["Choose the company setting"]
B --> C{"Change accepted?"}
C -->|yes| D["Show or hide placeholders in company views"]
C -->|no or uncertain| E["Read the visible error and resolve it before continuing"]
```
