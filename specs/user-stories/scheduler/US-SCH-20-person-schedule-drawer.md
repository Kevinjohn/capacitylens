# US-SCH-20 — Open a read-only person schedule

As a company member, I want to open a resource’s read-only schedule so that I can review their dated work and time off without leaving the current view.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner with access to the relevant page and eligible resource.

**Entry:** Schedule avatar for any visible eligible resource or Overview avatar for an eligible person or enabled placeholder, where the member has Overview access

**Documentation:** [Schedule](../../docs/using/read-the-schedule.md#see-your-own-work)

**Source:** [PersonScheduleTrigger.tsx](../../../apps/frontend/src/components/person-schedule/PersonScheduleTrigger.tsx), [PersonScheduleSheet.tsx](../../../apps/frontend/src/components/person-schedule/PersonScheduleSheet.tsx), [PersonScheduleEntry.tsx](../../../apps/frontend/src/components/person-schedule/PersonScheduleEntry.tsx)

## Acceptance criteria

- **View {name}’s schedule** is the avatar’s action. The avatar becomes an eye icon on hover or keyboard focus. The avatar opens a read-only side sheet listing dated allocations and, for tracked resources, personal time off overlapping the 28 days from the start of the current company week. Schedule can open enabled placeholders and external parties. Overview can open enabled placeholders and people.
- The heading is **{name}’s schedule**, followed by the date range. A placeholder’s title uses its job title and its discipline when available. Entries show their full date range even when they cross an edge of the four weeks. Entries sort by start, then end, with an allocation before time off if both dates tie. Work entries show activity (or **Activity** when the name is unavailable), colour, dates and available project/client labels, plus daily hours for Hours or Days on tracked resources. Task text appears when present and enabled. Note text appears when present. Time off shows type, dates and a note if permitted. Status, series and company closures do not appear.
- An empty range shows **Nothing scheduled in these four weeks.** Use **Close**, Escape or the backdrop to dismiss. Loss of the relevant feature, resource visibility in the scoped data or permission closes the sheet. A Schedule filter may remove just the opener. Dismissal returns focus to the connected avatar or the owning view’s fallback.

## User flow

```mermaid
flowchart TD
  A["Select an eligible avatar in Schedule or Overview"] --> B{"Dated work or personal time off in the company window?"}
  B -->|yes| Rows["Read dated work and personal time off, with available attribution, hours and notes"]
  B -->|no| Empty["Nothing scheduled in these four weeks"]
  Rows -->|Close, Escape, backdrop or loss of eligibility| Close["Drawer closes and restores focus to the avatar or view fallback"]
  Empty -->|Close, Escape, backdrop or loss of eligibility| Close
```

## Code flow

```mermaid
flowchart TD
  Schedule["SchedulerGridRow visible person, enabled placeholder or enabled external avatar"] --> Open["usePersonScheduleDrawer captures company, resource and opener"]
  Overview["CapacityOverviewTableGrid person or enabled placeholder avatar on permitted Overview page"] --> Open
  Open --> Access["usePersonSchedule checks live permission, company and resource visibility"]
  Access -->|available| Build["buildPersonSchedule projects overlaps by date, with work first on a full tie"]
  Access -->|unavailable at entry| Unavailable["PersonScheduleSheet stays closed"]
  Access -->|eligibility lost while open| Close["Close the sheet and restore focus to the connected avatar or view fallback"]
  Build -->|none in window| Empty["PersonScheduleSheet shows empty state"]
  Build -->|entries| Rows["Show dated work and personal time-off details with permitted fields"]
  Rows -->|dismiss| Close
  Empty -->|dismiss| Close
  Rows -->|Filters remove the opener| OPEN["Keep drawer open while the active resource remains eligible"]
  OPEN -->|Eligibility lost| Close
  Empty -->|Filters remove the opener| OPEN
  OPEN -->|dismiss| Close
```

The sheet uses authorized, role-projected [planning rows](../REFERENCE.md#planning-reads-and-writes) already in the current page. Its date window is independent of Schedule zoom and filters and the Overview horizon. Tracked resources can have personal time off. Personal time-off note visibility follows the effective grant checked in `usePersonSchedule`.

**Code references:**

- [SchedulerGridRow.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L43)
- [CapacityOverviewTableGrid.tsx](../../../apps/frontend/src/components/capacity-overview/CapacityOverviewTableGrid.tsx#L83)
- [usePersonScheduleDrawer.ts](../../../apps/frontend/src/components/person-schedule/usePersonScheduleDrawer.ts#L14)
- [usePersonSchedule.ts](../../../apps/frontend/src/components/person-schedule/usePersonSchedule.ts#L85)
- [personScheduleModel.ts](../../../apps/frontend/src/components/person-schedule/personScheduleModel.ts#L193)
- [PersonScheduleSheet.tsx](../../../apps/frontend/src/components/person-schedule/PersonScheduleSheet.tsx#L18)
- [PersonScheduleSheet.test.tsx](../../../apps/frontend/src/components/person-schedule/PersonScheduleSheet.test.tsx#L116)
