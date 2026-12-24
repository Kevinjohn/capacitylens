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

## Code flow

The [company setting write path](../REFERENCE.md#company-setting-writes) traces the common no-op, server commit, refusal and reconciliation branches.

```mermaid
flowchart TD
  flags["useSettingsViewModel reads hasVisibleTaskFieldInSchedule and canEdit"] --> switch["CompanyFeaturesSection renders the showTaskFieldInSchedule switch"]
  switch --> access{"Editable?"}
  access -->|no| disabled["Read-only control dispatches no request"]
  access -->|changed| command["updateSetting passes showTaskFieldInSchedule to the shared company setting write path"]
  command -->|accepted state| saved["hasVisibleTaskFieldInSchedule reads the accepted company setting"]
  saved --> field["AllocationScheduleFields TaskField uses the flag to show or omit the form input"]
  saved --> bar["AllocationBar uses Task in the accessible name and in the popover when enabled"]
```

**Code references:** [useSettingsViewModel.ts:64](../../../apps/frontend/src/components/settings/useSettingsViewModel.ts#L64) · [SettingsSchedulingSection.tsx:183](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx#L183) · [selectors.ts:76](../../../apps/frontend/src/store/selectors.ts#L76) · [AllocationScheduleFields.tsx:46](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx#L46) · [AllocationBar.tsx:82](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L82) · [AllocationBar.tsx:466](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L466)
