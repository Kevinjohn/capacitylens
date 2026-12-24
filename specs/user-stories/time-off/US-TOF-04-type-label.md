# US-TOF-04 — Time-off list reads terse; the type label lives on the timeline

As a company member, I want the time-off list to show who is away and for how long so that I can scan upcoming availability changes.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Time off → Personal time off → resource group; Schedule → the resource’s time-off block

**Documentation:** [time-off.md](../../docs/using/time-off.md)

**Source:** [TimeOffList.tsx](../../../apps/frontend/src/components/time-off/TimeOffList.tsx) · [ResourceLane.tsx](../../../apps/frontend/src/components/scheduler/ResourceLane.tsx)

## Acceptance criteria

- The Time off list groups entries under each resource and shows each entry’s start date and length in days; it does not show the type.
- The Schedule block shows the type (Holiday, Sick, Unpaid or Other) when the block is wider than 44 pixels, and always exposes it to assistive technology.

## User flow

```mermaid
flowchart TD
  List["Open Personal time off"] --> Scan["Scan resource, start date and duration"]
  Schedule["Open Schedule separately and find the resource’s time-off block"] --> Inspect["Read or hear its type"]
```
