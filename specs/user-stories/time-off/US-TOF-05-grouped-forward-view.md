# US-TOF-05 — Scan current and future time off by resource

As a company member, I want current and future time off grouped by resource so that upcoming time off is easy to review.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Time off page

**Documentation:** [time-off.md](../../docs/using/time-off.md)

**Source:** [TimeOffList.tsx](../../../apps/frontend/src/components/time-off/TimeOffList.tsx)

## Acceptance criteria

- The **All** tab shows both **Company closures** and **Personal time off**. Selecting one shows only that group; **All** restores both lists. Each group keeps its search and page. Existing links open the corresponding group, and browser Back and Forward restore earlier selections. The tabs are hidden when only one group is available. Personal entries share a compact list with the person’s name alongside their dates on wide screens.

- The Time off page groups entries by resource under **Personal time off**.
- The list shows 25 entries per page; its page footer (**Showing 1–25 of 64**, **Previous**, page numbers and **Next**) appears only when there are more. Removing or archiving the last row on a page shows the new last page. Above 10 entries a **Search Personal time off** field filters as you type by the person's name, ignoring case, and returns to the first page. A search without matches shows **Nothing matches** with **Clear search**, which returns focus to the field, distinct from the empty state.
- Resource groups sort by displayed name with stable resource IDs breaking ties; entries within a group sort by start date, end date and stable entry ID. Pages count entries, not people: a person whose entries continue on the next page keeps their heading on both.
- Entries that ended before the start of the current week are hidden without being deleted; entries for placeholders are hidden while Show placeholders is off.

## User flow

```mermaid
flowchart TD
  Page["Open Time off with All selected"] --> Sections["See Company closures and Personal time off"]
  Sections -->|Choose a section| Single["Show only that group; preserve searches and page numbers"]
  Single -->|Choose All| Sections
  Single -->|Back or Forward| Previous["Restore an earlier section selection"]
  Sections --> Eligible{"Any entries in the forward view?"}
  Eligible -->|yes| List["Scan current and future entries grouped by resource"]
  List -->|More than 10 entries| Search["Search by resource name; results return to page 1"]
  List -->|More than 25 matching entries| Pages["Move through pages of entries; repeated resource headings identify continuing entries"]
  Search -->|No matches| NoMatches["See Nothing matches; Clear search restores focus and page 1"]
  Eligible -->|no| Empty["See No time off booked"]
```
