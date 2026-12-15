# US-TOF-10 — Review current and upcoming company closures

As a company member, I want to review current and upcoming company closures so that I can see the dates the whole team is unavailable.

**Status:** Current
**Access:** Viewer, Editor, Admin or Owner with planning read access
**Entry:** Time off → **Company closures**
**Documentation:** [time-off.md](../../docs/using/time-off.md)
**Source:** [CompanyClosureSection.tsx](../../../apps/frontend/src/components/time-off/CompanyClosureSection.tsx), [timeOffView.ts](../../../apps/frontend/src/components/time-off/timeOffView.ts)

## Acceptance criteria

- The **Company closures** section shows each eligible closure’s name and inclusive date range, ordered by Start date, End date, then ID.
- A closure remains visible while its End date is on or after the start of the current company week. Older closures stay recorded and are absent from this forward list.
- Above 10 closures, **Search Company closures** filters by name across all pages. A search resets to page one. Show 25 closures per page and hide page controls when one page is enough. Removing the last closure on a page returns to the previous page.
- With no eligible closures, the section shows **No company closures planned.**
- The list is readable to every planning reader. **Add closure**, Edit and Delete appear only for planning writers.

## User flow

```mermaid
flowchart TD
  Page["Open Time off → Company closures"] --> Loading{"Company date available?"}
  Loading -->|no, initial read pending| Wait["See the loading state"]
  Loading -->|no, initial read failed| Error["See the shell's planning read error"]
  Loading -->|yes| List{"Any closures through or beyond this company week?"}
  List -->|yes| Rows["Review each closure name and date range"]
  List -->|no| Empty["See No company closures planned."]
  Rows --> History["Past closures remain out of this forward list"]
  Rows -->|Later refresh fails| Stale["See the existing list with the shell error"]
```

## Code flow

```mermaid
flowchart TD
  Route["/timeoff route"] --> DateGate{"CompanyDateRoute has company Today?"}
  DateGate -->|no, read pending| Loading["Hold page behind ContentLoadingState"]
  DateGate -->|no, planning read failed| Shell["Return null; shell displays planning error"]
  DateGate -->|yes| Page["TimeOffList renders CompanyClosureSection"]
  Page --> Data["useActiveScopedData reads the active company's role-projected closures"]
  Data --> Week["CompanyClosureSection derives company week start from Today and company week-start setting"]
  Week --> Project["buildClosureList keeps endDate >= weekStart; sorts by startDate, endDate and id"]
  Project -->|empty| Empty["Render No company closures planned."]
  Project -->|rows| PageRows["Filter closure names and page the ordered results"]
  PageRows --> Render["Render closure name and formatted inclusive date range"]
  Page --> Add["AddButton uses planning write access for Add closure"]
  Render --> Actions["EntityRows exposes write actions only to planning writers"]
```

The section renders the current role-projected planning data; it does not fetch independently. Planning-read authorization and projection are covered by [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes). The list boundary uses the company Today and week-start setting, not the browser date.

**Code references:**

- [router.tsx](../../../apps/frontend/src/router.tsx#L185)
- [CompanyDateRoute](../../../apps/frontend/src/router.tsx#L96)
- [CompanyClosureSection.tsx](../../../apps/frontend/src/components/time-off/CompanyClosureSection.tsx#L57)
- [timeOffView.ts](../../../apps/frontend/src/components/time-off/timeOffView.ts#L24)
- [useActiveScopedData](../../../apps/frontend/src/store/useScopedData.ts)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
- [CompanyClosureSection.test.tsx](../../../apps/frontend/src/components/time-off/CompanyClosureSection.test.tsx#L25)
