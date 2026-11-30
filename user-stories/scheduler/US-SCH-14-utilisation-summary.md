# US-SCH-14 — Overall and per-discipline utilisation summary

As an Editor, I want overall and discipline utilisation summaries so that I can compare workload across the visible period.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [SchedulerGrid.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- With Show Total Utilisation on, the Schedule header shows **Utilisation · {span}**, the average across tracked resources over the visible window.
- With Show Discipline Utilisation on, each group header other than External shows **{percent}% avg utilisation** for the visible window.
- Panning or changing **Weeks visible** changes the sample for both figures. A collapsed group shows its hidden-row count in place of the percentage.

## User flow

```mermaid
flowchart TD
  A["Viewer pans or changes Weeks visible"] --> B["Overall and discipline utilisation update for the visible span"]
  B -->|collapse a group| C["Hidden-row count replaces the group percentage"]
  C -->|expand| B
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
  Group -->|expanded, Discipline enabled and tracked rows| Mean["Render group mean"]
  Group -->|expanded, preference off or no tracked rows| Omit["No group percentage"]
```

**Code references:**

- [planningCapacity.ts](../../apps/frontend/src/store/planningCapacity.ts#L24)

- [useSchedulerGridModel.ts](../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L191)
- [useSchedulerGridModel.ts](../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L221)
- [schedulerModel.ts](../../apps/frontend/src/components/scheduler/schedulerModel.ts#L98)
- [schedulerGridDialog.ts](../../apps/frontend/src/components/scheduler/schedulerGridDialog.ts#L6)
- [SchedulerGridGroupHeader.tsx](../../apps/frontend/src/components/scheduler/SchedulerGridGroupHeader.tsx#L26)
- [SchedulerGridHeader.tsx](../../apps/frontend/src/components/scheduler/SchedulerGridHeader.tsx#L48)
- [SchedulerGrid.test.tsx](../../apps/frontend/src/components/scheduler/SchedulerGrid.test.tsx#L416)
