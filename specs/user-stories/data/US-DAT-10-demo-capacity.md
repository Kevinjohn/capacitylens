# US-DAT-10 — Find room for an extra day of work in the demo

As an evaluator, I want to compare the people booked on a project with their remaining capacity so that I can decide who could take on another day of work.

**Status:** Demo
**Access:** Signed in as the disposable demo Owner with the seeded schedule and measured capacity.
**Entry:** Schedule → Show filters → All projects → Queen Consolidated / Project Watchtower
**Documentation:** [Find capacity for Project Watchtower](../../docs/getting-started/try-the-demo.md#find-capacity-for-project-watchtower)
**Source:** [Seeded projects](../../../apps/backend/database/seed_data/org_tables.ts) · [Schedule filters](../../../apps/frontend/src/components/scheduler/SchedulerToolbarSections.tsx) · [Overview](../../../apps/frontend/src/components/capacity-overview/CapacityOverviewView.tsx)

## Acceptance criteria

- [Start the disposable demo](US-DAT-06-seed-and-no-reseed.md) and select **Queen Consolidated / Project Watchtower**. Review matching work. **Show unallocated** starts off in a fresh session and becomes available with the project filter.
- Select **Show unallocated** to include eligible people without matching work in the timeline. Their grayscale rows can still show other bookings. An unmatched person may already be fully booked.
- Choose **Clear filters**. Open **Overview** and turn on **Has availability**. The initial eight weeks start with the remainder of this week. Tentative work counts by default. A person qualifies with at least a quarter day free in any displayed week. A placeholder indicates unassigned demand.
- Compare the free days for the week in question. Check that the person has enough time for a full day of work. If nobody qualifies, review another week or change the horizon. These controls do not create or move a booking.

## User flow

```mermaid
flowchart TD
  project["Select Project Watchtower in Schedule filters"] --> team["Review matching bookings"]
  team --> other["Choose Show unallocated to see other eligible people in gray"]
  other --> clear["Clear filters and open Overview"]
  clear --> compare["Turn on Has availability and compare free days for the target week"]
  compare --> enough{"Can someone take the extra day?"}
  enough -->|Yes| candidate["Identify a person to consider for the work"]
  enough -->|No| horizon["Try another week or change the horizon"]
  horizon --> compare
```
