# US-TBR-03 — Re-centre on Today

As a company member, I want Today to recentre the timeline so that I can return to the current planning period.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [SchedulerToolbar.tsx](../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- **Today**, also available in the palette as **Go to today**, recentres on the week containing the server’s company-local date and keeps the current zoom. It can recentre again within the same week. If no company date is known, the action cannot move the Schedule.

## User flow

```mermaid
flowchart TD
  A["Viewer selects Today"]
  B["Schedule returns to the current company week"]
  C["Viewport scrolls to the recentered date"]
  A --> B
  B --> C
  A -->|Company date unavailable| HOLD["The date action waits for a known company day"]
  PALETTE["Choose Go to date in the palette"] --> DATE["Move to the configured week containing the typed date at the same zoom"]
```

## Code flow

```mermaid
flowchart TD
  TOOL["ToolbarDateNavigation invokes goToToday"] --> TODAY{"schedulerSlice has planning.today?"}
  PAL["buildPaletteItems Today action navigates to Schedule"] --> TODAY
  TODAY -->|No| NONE["Leave viewport state unchanged"]
  TODAY -->|Yes| RECENTER["recenterOn sets focus to configured start of the selected week and increments recenter token"]
  DATE["buildPaletteItems Go to date navigates to Schedule and calls goToDate for valid ISO query"] --> RECENTER
  RECENTER --> VIEW["useViewportAlignment scrolls to focus, including same-date re-centre"]
  VIEW --> KEEP["SchedulerGrid uses the existing zoom"]
```

See [Command palette](../navigation/US-NAV-08-command-palette.md) for entering a date.

**Code references:** [buildPaletteItems.ts:61](../../apps/frontend/src/components/buildPaletteItems.ts#L61) · [schedulerSlice.ts:199](../../apps/frontend/src/store/slices/schedulerSlice.ts#L199) · [useSchedulerViewport.ts:169](../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts#L169) · [ToolbarDateNavigation.tsx](../../apps/frontend/src/components/scheduler/ToolbarDateNavigation.tsx), [SchedulerToolbar.tsx](../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx), [schedulerSlice.ts](../../apps/frontend/src/store/slices/schedulerSlice.ts), [storeRules.ts](../../apps/frontend/src/store/storeRules.ts), [useSchedulerViewport.ts](../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts)
