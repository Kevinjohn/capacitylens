# US-SET-20 — Choose scheduling units

As a company Editor, I want to choose scheduling units so that bookings use the company’s preferred measure.

**Status:** Current
**Access:** Owner, Admin and Editor can change the setting. Viewer can read it.
**Entry:** Settings → Company setup → Allocation units
**Documentation:** [Settings](../../docs/using/settings.md#company-setup)
**Source:** [SettingsSchedulingSection.tsx](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx)

## Acceptance criteria

| Field            | Control           | Required/default/conditions                                                                                                                                                                |
| ---------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Allocation units | Segmented control | Accessible name: Scheduling input. Company-wide **Hours**, **Days** or **Blocks**. New companies start with **Days**. A missing or null setting displays **Hours**. Read-only for Viewers. |

## User flow

```mermaid
flowchart TD
A["Open Settings → Allocation units"] --> B["Choose the company setting"]
B --> C{"Change accepted?"}
C -->|yes| D["Use the selected allocation inputs"]
C -->|no or uncertain| E["Read the visible error and resolve it before continuing"]
```
