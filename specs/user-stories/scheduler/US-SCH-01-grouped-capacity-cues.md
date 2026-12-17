# US-SCH-01 — Resources grouped by discipline, with capacity cues

As an Editor, I want resources grouped by discipline with capacity cues so that I can spot workload and availability while planning.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](https://kevinjohn.github.io/capacitylens/using/read-the-schedule.html#find-a-person-s-row)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- With disciplines enabled, the Schedule groups resources by discipline, with people who have none under **Unassigned**; otherwise they appear under **Resources**. Either fallback splits into **Studio** and **Supplementary** when an active Supplementary person exists, and external parties appear under **External party**. The Supplementary decision uses active data before Schedule filtering. Studio people precede Supplementary when grouped by engagement. Favourites lead within each set, then people by name. Placeholders come last, and empty bands are omitted.
- With Show Personal Utilisation on, each tracked resource’s row shows its utilisation for the visible window.
- Over-capacity and unavailable days are visibly marked.

## User flow

```mermaid
flowchart TD
  A["Viewer opens Schedule"]
  B["Show discipline headings when enabled, then fallback bands and External party"]
  C["Capacity cues show utilisation, availability and over-capacity"]
  A --> B
  B -->|Rows available| ORDER["Studio then Supplementary when split. Favourites lead within each group and placeholders follow people"]
  ORDER --> C
  B -->|No projected rows| EMPTY["Show Clear filters if a filter is active, or Go to Resources otherwise"]
```

## Code flow

```mermaid
flowchart TD
  Read["buildPlanningCapacity → buildCapacitySection derives capacity from confirmed rows and company Today"] --> Grid["useSchedulerGridModel reads scoped data, settings and capacity"]
  Grid --> Group["useSchedulerModelProjection → buildSchedulerModel → buildResourceGroups"]
  Group -->|disciplines enabled| Discipline["Discipline and fallback groups"]
  Group -->|disciplines disabled| Engagement["Staffing or default grouping"]
  Discipline --> Filter["Apply feature visibility and row filters; omit empty groups"]
  Engagement --> Filter
  Filter -->|rows available| View["applyVisibleUtilisation samples current visible dates"]
  Filter -->|no groups| Empty["SchedulerEmptyRow offers Clear filters or Go to Resources"]
  View --> Row["SchedulerGridRow renders utilisation cues and ResourceLane day cues"]
```

Supplementary people can introduce staffing subgroups. Placeholder and External visibility apply independently. The Schedule uses the authorized company [planning read](../REFERENCE.md#planning-reads-and-writes) for its rows and company Today. An empty projected schedule can offer Clear filters or a Resources action depending on committed filters, available to any Schedule reader.

**Code references:**

- [planningCapacity.ts](../../../apps/frontend/src/store/planningCapacity.ts#L24)
- [useSchedulerGridModel.ts](../../../apps/frontend/src/components/scheduler/useSchedulerGridModel.ts#L102)
- [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L132)
- [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L208)
- [SchedulerEmptyRow](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L71)
- [SchedulerGridRow.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L128)
- [ResourceLane.tsx](../../../apps/frontend/src/components/scheduler/ResourceLane.tsx#L167)
