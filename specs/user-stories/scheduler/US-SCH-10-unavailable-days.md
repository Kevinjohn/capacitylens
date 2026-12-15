# US-SCH-10 — Unavailable days are greyed (weekends, non-working days, time off)

As an Editor, I want non-working and time-off days distinguished so that I can plan around available days.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](../../docs/using/read-the-schedule.md#change-the-weeks-on-screen)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- At a base day width of at least 18 px, zero-capacity or creation-blocked dates are shaded. These include applicable non-working days, closure or time-off dates, and days outside personal start/end availability. The lower half of an otherwise available personal half day is shaded.
- At coarser zoom the day shading is omitted; time off still shows as its own block (see [US-SCH-11](US-SCH-11-time-off-block.md)).

## User flow

```mermaid
flowchart TD
  A["Viewer changes the visible weeks or pans the Schedule"] --> B{"Base day width at least 18 px?"}
  B -->|yes| Fine["Shade unavailable days, including outside personal date bounds. Half-shade otherwise available personal half days"]
  B -->|no| Coarse["Omit daily shading and keep separate time-off blocks"]
```

## Code flow

```mermaid
flowchart TD
  Read["buildPlanningCapacity → buildCapacitySection derives day availability"] --> State["buildDayStates combines derived capacity with the effective calendar and absence"]
  State -->|blocked or tracked availability zero| Unavailable["Set unavailable"]
  State -->|tracked, available and half day| Half["Set partialCapacity"]
  State -->|ordinary available day| None["No tint"]
  Unavailable --> Geometry{"Column geometry enables perDayColumns?"}
  Half --> Geometry
  Geometry -->|yes| Layers["CalendarLayers renders full or bottom-half tint"]
  Geometry -->|no| Coarse["Skip daily tint; keep separate absence block"]
  State --> DRAW["Lane drawing uses creationBlocked. Work submission separately checks personal date bounds"]
```

Fine-column tint starts at the 18 px base width. The local calendar and absence check supplies `creationBlocked`. External rows use the company calendar and have no personal absence or closure shading. Pointer-down draw eligibility uses `creationBlocked`, which checks the effective calendar, time off and closures. It can open a form on a grey day outside personal date bounds. Work form submission separately checks placement.

**Code references:**

- [planningCapacity.ts](../../../apps/frontend/src/store/planningCapacity.ts#L24)
- [schedulerRowCapacity.ts](../../../apps/frontend/src/components/scheduler/schedulerRowCapacity.ts#L33)
- [schedulerRowModel.ts](../../../apps/frontend/src/components/scheduler/schedulerRowModel.ts#L120)
- [schedulerConfig.ts](../../../apps/frontend/src/lib/schedulerConfig.ts#L20)
- [columnGeometry.ts](../../../apps/frontend/src/components/scheduler/columnGeometry.ts#L232)
- [ResourceLane.tsx](../../../apps/frontend/src/components/scheduler/ResourceLane.tsx#L52)
- [availability.ts](../../../packages/shared/src/lib/capacity/availability.ts#L113)
