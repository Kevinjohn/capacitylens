# US-SET-20 — Choose scheduling units

As a company Editor, I want to choose scheduling units so that bookings use the company’s preferred measure.

**Status:** Current
**Access:** Owner, Admin and Editor can change the setting. Viewer can read it.
**Entry:** Settings → Company setup → Allocation units
**Documentation:** [Settings](../../docs-src/using/settings.md#company-setup)
**Source:** [SettingsSchedulingSection.tsx](../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx)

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

## Code flow

The [company setting write path](../REFERENCE.md#company-setting-writes) traces the common no-op, server commit, refusal and reconciliation branches.

```mermaid
flowchart TD
  read["resolveSchedulingMode reads the stored mode, using Hours only if null or missing"] --> control["SchedulingModeSection renders current setting and disables when canEdit is false"]
  control -->|new editable selection| write["updateSetting sends schedulingMode through shared company write path"]
  write -->|accepted state| dialog["useAllocationDialogState and AllocationScheduleFields read the new mode"]
  dialog -->|external party| span["Start Date and End Date, no load control"]
  dialog -->|tracked assignee, Hours| hours["Start Date, End Date and Hours per day"]
  dialog -->|tracked assignee, Days| days["Start Date, Days of work and Days over"]
  dialog -->|tracked assignee, Blocks| blocks["Start Date and Days over"]
```

**Code references:** [selectors.ts:36](../../apps/frontend/src/store/selectors.ts#L36) · [SettingsSchedulingSection.tsx:65](../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx#L65) · [initial_company_defaults_service.ts:30](../../apps/backend/app/services/initial_company_defaults_service.ts#L30) · [useAllocationDialogState.ts:43](../../apps/frontend/src/components/scheduler/useAllocationDialogState.ts#L43) · [AllocationScheduleFields.tsx:124](../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx#L124) · [AllocationScheduleFields.tsx:283](../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx#L283)
