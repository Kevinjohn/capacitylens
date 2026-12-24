# US-SET-15 — Set company working days

As a company Editor, I want to set company working days so that capacity reflects our shared work week.

**Status:** Current
**Access:** Owner, Admin and Editor can change the setting. Viewer can read it.
**Entry:** Settings → Company setup → Company-wide working days
**Documentation:** [Settings](../../docs/using/settings.md#company-setup)
**Source:** [SettingsWorkingDaysSection.tsx](../../../apps/frontend/src/components/settings/SettingsWorkingDaysSection.tsx)

## Acceptance criteria

| Field   | Control            | Required/default/conditions                                                                                                                                                                                                |
| ------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mon–Sun | Weekday checkboxes | Short weekday labels with full accessible names, ordered by the company week start. Selects stored days or the first five days of the company week (Mon–Fri by default), with at least one checked. Read-only for Viewers. |

- A change saves immediately and shows a notice on refusal. Existing booking dates stay in place when capacity is recalculated.
- A changed day shows at once while its save is unanswered, so several quick changes build on each other and all are saved. A refusal returns the days to the stored selection.
- A save from an out-of-date page is refused as described in [Company setting writes](../REFERENCE.md#company-setting-writes).

## User flow

```mermaid
flowchart TD
A["Open Settings: Company-wide working days"] --> B["Choose the company setting"]
B --> C{"Change accepted?"}
C -->|yes| D["Recalculate capacity while keeping booking dates"]
C -->|no or uncertain| E["Read the visible error and resolve it before continuing"]
```

## Code flow

The [company setting write path](../REFERENCE.md#company-setting-writes) traces the common no-op, server commit, refusal and reconciliation branches.

```mermaid
flowchart TD
  view["SettingsCompanySetupSections supplies company week order, working days including unanswered saves, and canEdit"] --> inputs["SettingsWorkingDaysSection renders WorkingDayCheckbox controls"]
  inputs --> guard{"Editable and not the last checked day?"}
  guard -->|no| disabled["Disabled checkbox sends nothing; last day references minimum explanation"]
  guard -->|yes and changed| patch["WorkingDayCheckbox calls updateSetting with the added or removed day"]
  patch --> commit["Shared write path normalizes and validates workingDays"]
  commit -->|accepted state| read["listCompanyWorkingDays reads the new company pattern"]
  read --> capacity["Calendar and schedule use the new pattern for availability and capacity"]
```

**Code references:** [SettingsSchedulingSection.tsx:210](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx#L210) · [SettingsWorkingDaysSection.tsx:25](../../../apps/frontend/src/components/settings/SettingsWorkingDaysSection.tsx#L25) · [SettingsWorkingDaysSection.tsx:90](../../../apps/frontend/src/components/settings/SettingsWorkingDaysSection.tsx#L90) · [planningActions.ts:545](../../../apps/frontend/src/store/planningActions.ts#L555) · [selectors.ts](../../../apps/frontend/src/store/selectors.ts#L94) · [Working-week default](../../../packages/shared/src/lib/workingWeek.ts#L23)
