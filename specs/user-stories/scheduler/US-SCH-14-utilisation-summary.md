# US-SCH-14 — Overall and per-discipline utilisation summary

As an Editor, I want overall and discipline utilisation summaries so that I can compare workload across the visible period.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](../../docs/using/read-the-schedule.md#spot-overwork)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- With Show Total Utilisation on, the Schedule header shows **Utilisation · {span}**, the mean of the per-resource ratios for tracked rows in currently projected groups over the selected window. Rows hidden by group collapse still count. With no tracked rows, the enabled total is 0%.
- With Show Discipline Utilisation on, an expanded, non-external group with tracked rows shows **{percent}% avg utilisation** for the visible window.
- When space is tight, the summary stays beside the group name and shows just the percentage or hidden count. The full label remains available to screen readers.
- Panning or changing **Weeks visible** changes the sample for both figures. Dates with zero availability are excluded from each resource’s ratio. A collapsed group shows its hidden-row count in place of the percentage. Settings offers **Show Discipline Utilisation** while disciplines are enabled; its stored choice can still govern eligible fallback bands.

## User flow

```mermaid
flowchart TD
  A["Viewer pans or changes Weeks visible"] --> TOTAL{"Show Total Utilisation on?"}
  TOTAL -->|Yes and tracked rows remain| B["Show projected tracked-row mean, including rows in collapsed groups"]
  TOTAL -->|Yes and no tracked rows| ZERO["Show 0% total"]
  TOTAL -->|No| OFF["Hide total"]
  A --> GROUP{"Group summary state"}
  GROUP -->|Collapsed| C["Show hidden-row count"]
  GROUP -->|Expanded, enabled and with tracked rows| AVG["Show average"]
  GROUP -->|Expanded external, disabled preference or no tracked rows| NONE["No group percentage"]
```

## Code flow

```mermaid
flowchart TD
  Capacity["buildPlanningCapacity → buildCapacitySection derives daily capacity"] --> Row
  Model["useSchedulerGridModel derives visible range from scroll or zoom"] --> Row["applyVisibleUtilisation computes per-resource ratio from the capacity figures"]
  Row --> Total["buildAverageUtilisationLabel across tracked rows in projected groups"]
  Row --> Group["SchedulerGridGroupHeader averages each group’s tracked rows"]
  Total -->|Total enabled| All["SchedulerGridHeader renders mean or 0% without tracked rows"]
  Total -->|Total disabled| Hidden["No total"]
  Group -->|collapsed| Count["Show hidden row count"]
  Group -->|expanded, Show Discipline Utilisation on and tracked rows| Mean["Render group mean"]
  Group -->|expanded external, preference off or no tracked rows| Omit["No group percentage"]
```

**Code references:**

- [planningCapacity.ts](../../../apps/frontend/src/store/planningCapacity.ts#L24)
- [useSchedulerGridModel.ts](../../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L199)
- [useSchedulerGridModel.ts](../../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L221)
- [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L98)
- [schedulerGridDialog.ts](../../../apps/frontend/src/components/scheduler/schedulerGridDialog.ts#L6)
- [SchedulerGridGroupHeader.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridGroupHeader.tsx#L26)
- [SchedulerGridHeader.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridHeader.tsx#L48)
- [SchedulerGrid.test.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.test.tsx#L416)
