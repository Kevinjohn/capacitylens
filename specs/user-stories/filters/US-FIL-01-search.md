# US-FIL-01 — Search resources by name or job title

As a company member, I want to search resources by name or job title so that I can find the people I want to review.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Search people…** matches resource display name, stored name or job title, using substring matching that ignores case and accents. Leading and trailing whitespace is ignored. An unnamed placeholder can match its displayed name. The input limits search to 256 UTF-16 code units and refuses an overlong paste with **This is too long.**
- Deleting the query removes search while keeping the other filters. An accepted edit or paste clears the overlong-paste error. **Clear filters** resets the query and other filters; a displayed paste error can remain until another accepted input or the filter row closes.
- The work filters match a row on bookings anywhere in the loaded timeline, not only in the visible weeks.

## User flow

```mermaid
flowchart TD
  N1["Open Show filters and enter a name or job title in Search people"]
  N2["Matching resources remain after the search settles"]
  B1["No matches: see the empty state and clear filters"]
  B2["Clear the query: matching rows return"]
  N1 --> N2
  N1 -->|Overlong paste| ERROR["Paste is refused and the input shows an error"]
  N1 -.-> B1
  N1 -.-> B2
```
