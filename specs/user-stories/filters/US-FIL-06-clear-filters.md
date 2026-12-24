# US-FIL-06 — Clear all filters at once

As a company member, I want to clear all active filters at once so that I can return to the full schedule quickly.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Clear filters** is enabled only when nonblank committed search, a discipline, client, project or activity filter is set, or Tentative is turned off.
- **Clear filters** uses the same neutral outline style and sentence-case label while enabled or disabled; active filters do not change its colour or add a destructive icon.
- Selecting it resets search, every selection filter, **Tentative** (back on) and **Show unallocated** (back off). A displayed overlong-paste error may remain until another accepted search edit or paste, or until the filter row closes.

## User flow

```mermaid
flowchart TD
  N1["Choose Clear filters"]
  N2["search, selection filters, Tentative and Show unallocated reset"]
  N3["schedule recalculates with every filter reset"]
  N1 --> N2
  N2 --> N3
  N2 -->|Paste error already visible| ERROR["The message remains until accepted search input or closing the filter row"]
```
