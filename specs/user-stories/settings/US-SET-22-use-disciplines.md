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

## Code flow

The [company setting write path](../REFERENCE.md#company-setting-writes) traces the common no-op, server commit, refusal and reconciliation branches.

```mermaid
flowchart TD
  flags["useSettingsViewModel reads hasDisciplinesEnabled and canEdit"] --> switch["CompanyFeaturesSection renders the disciplinesEnabled switch"]
  switch --> access{"Editable?"}
  access -->|no| disabled["Read-only control dispatches no request"]
  access -->|changed| command["updateSetting passes disciplinesEnabled to the shared company setting write path"]
  command -->|accepted state| saved["hasDisciplinesEnabled reads the accepted company setting"]
  saved --> route["useVisibleRoutes hides the route link when disabled; DisciplineRoute redirects direct entry"]
  saved --> form["ResourceForm shows Discipline only when the flag is on and options exist"]
  saved --> grid["Schedule model uses or skips discipline grouping"]
```

**Code references:** [useSettingsViewModel.ts:64](../../../apps/frontend/src/components/settings/useSettingsViewModel.ts#L64) · [SettingsSchedulingSection.tsx:151](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx#L151) · [selectors.ts:40](../../../apps/frontend/src/store/selectors.ts#L40) · [initial_company_defaults_service.ts:34](../../../apps/backend/app/services/initial_company_defaults_service.ts#L34) · [router.tsx:106](../../../apps/frontend/src/router.tsx#L106) · [ResourceForm.tsx:106](../../../apps/frontend/src/components/resources/ResourceForm.tsx#L106) · [ResourceForm.tsx:222](../../../apps/frontend/src/components/resources/ResourceForm.tsx#L222) · [useSchedulerGridModel.ts:164](../../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L164)
