# US-SCH-20 — Open a read-only person schedule

As a company member, I want to open a resource’s read-only schedule so that I can review their dated work and time off without leaving the current view.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule avatar for any visible eligible resource or Overview avatar for an eligible person or enabled placeholder, where the member has Overview access

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [PersonScheduleTrigger.tsx](../../apps/frontend/src/components/person-schedule/PersonScheduleTrigger.tsx), [PersonScheduleSheet.tsx](../../apps/frontend/src/components/person-schedule/PersonScheduleSheet.tsx), [PersonScheduleEntry.tsx](../../apps/frontend/src/components/person-schedule/PersonScheduleEntry.tsx)

## Acceptance criteria

- The avatar opens a read-only side sheet listing dated allocations and, for tracked resources, personal time off overlapping the 28 days from the start of the current company week. Schedule can open enabled placeholders and external parties. Overview can open enabled placeholders and people.
- If the resource becomes ineligible, the sheet closes. Dismissal returns focus to the connected avatar or the owning view’s fallback.

## User flow

```mermaid
flowchart TD
  A["Select an eligible avatar in Schedule or Overview"] --> B{"Dated work or personal time off in the company window?"}
  B -->|yes| Rows["Review entries in the read-only drawer"]
  B -->|no| Empty["See the empty state"]
  Rows -->|dismiss or lose access| Close["Drawer closes and restores focus to the avatar or view fallback"]
  Empty -->|dismiss or lose access| Close
```

## Code flow

```mermaid
flowchart TD
  Schedule["SchedulerGridRow visible person, enabled placeholder or enabled external avatar"] --> Open["usePersonScheduleDrawer captures company, resource and opener"]
  Overview["CapacityOverviewTableGrid person or enabled placeholder avatar on permitted Overview page"] --> Open
  Open --> Access["usePersonSchedule checks live permission, company and resource visibility"]
  Access -->|available| Build["buildPersonSchedule projects company-week-based 28-day overlaps"]
  Access -->|unavailable or access lost| Unavailable["PersonScheduleSheet stays closed or closes on access loss"]
  Build -->|none in window| Empty["PersonScheduleSheet shows empty state"]
  Build -->|entries| Rows["Show allocations and permitted time-off details"]
  Rows --> Close["Dismiss sheet and restore focus to connected opener or fallback"]
  Empty --> Close
  Unavailable --> Close
```

The projection is independent of Schedule zoom or filters and Overview horizon. Tracked resources can have personal time off. Personal time-off note visibility follows the effective grant checked in `usePersonSchedule`.

**Code references:**

- [SchedulerGridRow.tsx](../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L43)
- [CapacityOverviewTableGrid.tsx](../../apps/frontend/src/components/capacity-overview/CapacityOverviewTableGrid.tsx#L83)
- [usePersonScheduleDrawer.ts](../../apps/frontend/src/components/person-schedule/usePersonScheduleDrawer.ts#L14)
- [usePersonSchedule.ts](../../apps/frontend/src/components/person-schedule/usePersonSchedule.ts#L62)
- [personScheduleModel.ts](../../apps/frontend/src/components/person-schedule/personScheduleModel.ts#L113)
- [PersonScheduleSheet.tsx](../../apps/frontend/src/components/person-schedule/PersonScheduleSheet.tsx#L18)
- [usePersonSchedule.test.tsx](../../apps/frontend/src/components/person-schedule/usePersonSchedule.test.tsx#L103)
