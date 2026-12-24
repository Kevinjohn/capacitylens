# US-SET-05 — Minimise weekend columns

As a company member, I want to minimise weekend columns so that working days have more room on screen.

**Status:** Current
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Settings → My display → Schedule on this device
**Documentation:** [Settings](../../docs/using/settings.md#my-display)
**Source:** [ScheduleViewSection](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx#L95)

## Acceptance criteria

| Field             | Control | Required/default/conditions                                                                                                                                      |
| ----------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Minimise weekends | Switch  | On by default; this device only. Narrows the Saturday and Sunday columns whenever day columns are wider than the narrow weekend width; weekend work still shows. |

## User flow

```mermaid
flowchart TD
A["Open Settings: Schedule on this device"] --> B["Switch Minimise weekends on or off"]
B --> C{"Current zoom uses individual day columns with room to narrow weekends?"}
C -->|Yes| D["Setting controls weekend widths; all dates stay visible"]
C -->|No| E["Column widths stay the same"]
```
