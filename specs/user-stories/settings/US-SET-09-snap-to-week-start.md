# US-SET-09 — Snap the schedule to week boundaries

As a company member, I want the schedule to align to week boundaries so that weekly planning stays easy to read.

**Status:** Current — automatic Schedule behaviour; no Settings switch.
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Schedule horizontal scrolling
**Documentation:** [Schedule](../../docs/using/read-the-schedule.md)
**Source:** [useSchedulerViewport.ts](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts), [displayPrefs.ts](../../../apps/frontend/src/lib/displayPrefs.ts)

## Acceptance criteria

- After an eligible free horizontal scroll is idle for 120 ms, the schedule aligns its left edge to the start of the company week. Allocation dragging skips the automatic snap; releasing a drag can leave the view midweek until another eligible scroll. [Navigation snapping](../toolbar/US-TBR-08-week-start-snap.md) covers the related programmatic alignment and drag details.
- This happens automatically; there is no Settings switch.

## User flow

```mermaid
flowchart TD
  A["Scroll the Schedule horizontally"] -->|Free scroll| B["Stop scrolling"]
  B --> C["The visible range aligns to the company week start"]
  A -->|Allocation drag| D["View can remain midweek until another eligible scroll"]
```

## Code flow

Date navigation follows its own company-week path, described in [US-TBR-08](../toolbar/US-TBR-08-week-start-snap.md#code-flow).

```mermaid
flowchart TD
  pref["readStoredWeekSnapOverride supplies the default-on test override"] --> scroll["useViewportScrolling observes scroll and publishes offsets"]
  scroll --> changed{"Horizontal movement without an allocation drag?"}
  changed -->|no| leave["Leave week snap untouched"]
  changed -->|yes, outside an allocation drag| edge["Update left edge index"]
  edge --> enabled{"Week snapping enabled?"}
  enabled -->|no| leave
  enabled -->|yes| idle["Reset WEEK_SNAP_IDLE_MS timer"]
  idle --> target["If node still exists and no drag is active, resolveWeekStartSnapTarget"]
  target -->|valid offset| move["setScrollLeft applies the current left-edge week start offset"]
  target -->|no target| leave
```

**Code references:** [displayPrefs.ts:212](../../../apps/frontend/src/lib/displayPrefs.ts#L212) · [runtimeSlice.ts:78](../../../apps/frontend/src/store/slices/runtimeSlice.ts#L78) · [useSchedulerViewport.ts:275](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts#L275) · [resolveWeekStartSnapTarget.ts:25](../../../apps/frontend/src/components/scheduler/resolveWeekStartSnapTarget.ts#L25)
