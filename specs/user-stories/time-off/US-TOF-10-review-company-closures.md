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
