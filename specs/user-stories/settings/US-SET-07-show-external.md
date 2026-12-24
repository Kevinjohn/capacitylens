# US-SET-07 — Show external resources

As an Editor, I want to show or hide external resources so that I can focus on the work my company manages.

**Status:** Current
**Access:** Editor and above; Viewers can read the setting.
**Entry:** Settings → Scheduling features → Show external resources
**Documentation:** [Settings](../../docs/using/settings.md#scheduling-features)
**Source:** [SettingsSchedulingSection.tsx](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx)

## Acceptance criteria

| Field                   | Control | Required/default/conditions                                                   |
| ----------------------- | ------- | ----------------------------------------------------------------------------- |
| Show external resources | Switch  | Off for new companies and when unset. Company-wide; hiding keeps the records. |

## User flow

```mermaid
flowchart TD
A["Open Settings: Show external resources"] --> B["Choose the company setting"]
B --> C{"Change accepted?"}
C -->|yes| D["Show or hide external parties in company views"]
C -->|no or uncertain| E["Read the visible error and resolve it before continuing"]
```
