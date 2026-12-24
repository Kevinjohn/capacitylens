# US-FIL-03 — Filter by client

As a company member, I want to filter allocations by client while keeping capacity cues truthful so that I can review client work without hiding total workload.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Filter by client** defaults to **All clients**, followed by Internal, then other clients by name. Choosing a client shows matching bars on matching rows and hides unmatched rows by default. Booked load on retained rows is calculated independently of this filter.
- **Show unallocated** reveals eligible unmatched resources as grayscale rows with any other work allowed by **Tentative**. **All clients** clears the client and project choices.

## User flow

```mermaid
flowchart TD
  N1["Choose a client"]
  N2["Matching rows show client work. Their booked load still includes other work"]
  B1["Show unallocated: eligible unmatched rows dim and show other non-hidden work"]
  N1 --> N2
  N1 -.-> B1
  N1 -.-> CLEAR["All clients resets the client and project choices"]
```
