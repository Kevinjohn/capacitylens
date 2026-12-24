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

## Code flow

The [company setting write path](../REFERENCE.md#company-setting-writes) traces the common no-op, server commit, refusal and reconciliation branches. The setting affects entry to the page. During a view-as Admin projection the control can look enabled while the store refuses the action.

```mermaid
flowchart TD
  reader["resolveCapacityOverviewAccess supplies saved choice; useSettingsViewModel reads effective role"] --> control{"CapacityOverviewAccessSection enabled for Owner or Admin role?"}
  control -->|no| off["Show selection without edit"]
  control -->|yes and changed| store["updateSetting calls updateCompany"]
  store -->|view-as or read-only| block["isPlanningWriteBlocked shows notice before any send"]
  store -->|writable| write["Shared company write path reaches SettingsIntentService.update"]
  write -->|server role not Owner or Admin| refuse["SettingsIntentService.update refuses the change"]
  write -->|accepted state| routes["useVisibleRoutes and CapacityOverviewRoute reevaluate page access"]
  routes -->|pending| pending["Defer route decision and show loading when opened"]
  routes -->|allowed| page["Show Overview link and render Overview through CompanyDateRoute"]
  routes -->|denied| fallback["Hide link; direct route replaces URL with Schedule"]
```

**Code references:** [useSettingsViewModel.ts:64](../../../apps/frontend/src/components/settings/useSettingsViewModel.ts#L64) · [SettingsSchedulingSection.tsx:36](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx#L36) · [PermissionProvider.tsx:93](../../../apps/frontend/src/auth/PermissionProvider.tsx#L93) · [Planning write access](../../../apps/frontend/src/store/planningActions.ts) · [settings_intent_service.ts](../../../apps/backend/app/services/planning/handlers/settings_intent_service.ts#L35) · [useVisibleRoutes.ts:37](../../../apps/frontend/src/components/useVisibleRoutes.ts#L37) · [router.tsx:112](../../../apps/frontend/src/router.tsx#L112)
