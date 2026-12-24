# US-FIL-05 — Hide tentative allocations

As a company member, I want to hide tentative allocations so that I can present a confirmed plan while capacity still counts tentative work.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`) → Show filters

**Documentation:** [Filter and search](../../docs/using/read-the-schedule.md#filter-and-search)

**Source:** [SchedulerToolbarSections.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx)

## Acceptance criteria

- **Tentative** starts on. Turning it off hides tentative bars; turning it on restores them.
- Capacity indicators use confirmed planning data, including tentative work hidden by this toggle. Turning the toggle back on restores bars eligible under the other filters.

## User flow

```mermaid
flowchart TD
  N1["Turn Tentative off"]
  N2["tentative bars hide; capacity still includes them"]
  N3["turn it on to restore bars"]
  N1 --> N2
  N2 --> N3
```
