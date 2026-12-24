# US-SCH-10 — Unavailable days are greyed (weekends, non-working days, time off)

As an Editor, I want non-working and time-off days distinguished so that I can plan around available days.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher

**Entry:** Schedule (`/`)

**Documentation:** [Schedule](../../docs/using/read-the-schedule.md#change-the-weeks-on-screen)

**Source:** [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx)

## Acceptance criteria

- At a base day width of at least 18 px, zero-capacity or creation-blocked dates are shaded. These include applicable non-working days, closure or time-off dates, and days outside personal start/end availability. The lower half of an otherwise available personal half day is shaded.
- External rows follow the company working days and show no time-off or closure shading.
- A draw can still open the form on a shaded day outside personal availability dates. Saving checks the dates separately.
- At coarser zoom the day shading is omitted; time off still shows as its own block (see [US-SCH-11](US-SCH-11-time-off-block.md)).

## User flow

```mermaid
flowchart TD
  A["Viewer changes the visible weeks or pans the Schedule"] --> B{"Base day width at least 18 px?"}
  B -->|yes| Fine["Shade unavailable days, including outside personal date bounds. Half-shade otherwise available personal half days"]
  B -->|no| Coarse["Omit daily shading and keep separate time-off blocks"]
```
