# US-SET-21 — Control Overview access

As an Owner or Admin, I want to control Overview access so that the page is available to the intended roles.

**Status:** Current
**Access:** Owner, Admin can change; all roles see configured access
**Entry:** Settings → Company setup → Overview access
**Documentation:** [Settings](../../docs/using/settings.md#company-setup)
**Source:** [SettingsSchedulingSection.tsx](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx)

## Acceptance criteria

| Field           | Control           | Required/default/conditions                                                             |
| --------------- | ----------------- | --------------------------------------------------------------------------------------- |
| Overview access | Segmented control | Admins, Admins & Editors, Everyone. Defaults to Admins; only Owner/Admin can change it. |

- During a read-only **View as member** session, the control can appear enabled for an Admin projection. Attempting to change it shows a read-only notice without sending a write.
- The selection controls who sees and can open Overview. Each member still receives their authorised planning allocations and resource data through the ordinary planning read.

## User flow

```mermaid
flowchart TD
A["Open Settings: Overview access"] --> B["Choose the company setting"]
B --> C{"Change accepted?"}
C -->|yes| D["Apply the selected Overview page access"]
C -->|no or uncertain| E["Read the visible error and resolve it before continuing"]
```
