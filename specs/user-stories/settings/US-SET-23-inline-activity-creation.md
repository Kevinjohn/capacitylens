# US-SET-23 — Create activities inline

As a company Editor, I want to enable inline activity creation so that I can add an activity while booking work.

**Status:** Current
**Access:** Owner, Admin and Editor can change the setting. Viewer can read it.
**Entry:** Settings → Scheduling features → Inline activity creation
**Documentation:** [Settings](../../docs/using/settings.md#scheduling-features)
**Source:** [SettingsSchedulingSection.tsx](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx)

## Acceptance criteria

| Field                    | Control | Required/default/conditions                                                                          |
| ------------------------ | ------- | ---------------------------------------------------------------------------------------------------- |
| Inline activity creation | Switch  | Company-wide and read-only for Viewers. Off by default. Enables Add activity in the allocation form. |

## User flow

```mermaid
flowchart TD
A["Open Settings: Inline activity creation"] --> B["Choose the company setting"]
B --> C{"Change accepted?"}
C -->|yes| D["Show or hide Add activity in booking forms"]
C -->|no or uncertain| E["Read the visible error and resolve it before continuing"]
```

## Code flow

The [company setting write path](../REFERENCE.md#company-setting-writes) traces the common no-op, server commit, refusal and reconciliation branches.

```mermaid
flowchart TD
  flags["useSettingsViewModel reads canCreateInlineActivity and canEdit"] --> switch["CompanyFeaturesSection renders the inlineActivityCreateEnabled switch"]
  switch --> access{"Editable?"}
  access -->|no| disabled["Read-only control dispatches no request"]
  access -->|changed| command["updateSetting passes inlineActivityCreateEnabled to the shared company setting write path"]
  command -->|accepted state| saved["canCreateInlineActivity reads the accepted company setting"]
  saved --> form{"AllocationTargetFields sees flag enabled and canEdit?"}
  form -->|yes| show["Mount InlineActivityField"]
  form -->|no| hide["Omit inline Add activity control"]
```

**Code references:** [useSettingsViewModel.ts:88](../../../apps/frontend/src/components/settings/useSettingsViewModel.ts#L88) · [SettingsSchedulingSection.tsx:175](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx#L175) · [selectors.ts:69](../../../apps/frontend/src/store/selectors.ts#L69) · [useAllocationDialogState.ts:82](../../../apps/frontend/src/components/scheduler/useAllocationDialogState.ts#L82) · [AllocationTargetFields.tsx:192](../../../apps/frontend/src/components/scheduler/AllocationTargetFields.tsx#L192)
