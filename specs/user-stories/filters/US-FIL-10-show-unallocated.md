# US-FIL-10 — Show resources without matching work

As a company member, I want to show unallocated resources while a client, project or activity lens is active so that I can see who has capacity outside the filtered work.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`), expanded filter row, after selecting a client, project or activity lens

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Show unallocated** is a checkbox available only while a client, project or activity lens is active. It starts unchecked in a fresh company scope and retains its previous state across lens changes until filters are cleared.
- Checking it reveals unmatched eligible resources as grayscale rows, with any other in-timeline work allowed by **Tentative**. Search, discipline and company visibility settings still apply. Booked load on retained rows is calculated independently of the work lens.

## User flow

```mermaid
flowchart TD
  N1["Choose a client, project or activity lens"]
  N2["Show unallocated appears with its current state"]
  N3["check it to show unmatched eligible resources and their other non-hidden work"]
  N4["uncheck it to hide them"]
  N1 --> N2
  N2 --> N3
  N3 --> N4
```
