# US-SET-05 — Minimise weekend columns

As a company member, I want to minimise weekend columns so that working days have more room on screen.

**Status:** Current
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Settings → My display → Schedule on this device
**Documentation:** [Settings](../../docs/using/settings.md#my-display)
**Source:** [ScheduleViewSection](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx#L95)

## Acceptance criteria

| Field             | Control | Required/default/conditions                                                                                                                                      |
| ----------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Minimise weekends | Switch  | On by default; this device only. Narrows the Saturday and Sunday columns whenever day columns are wider than the narrow weekend width; weekend work still shows. |

## User flow

```mermaid
flowchart TD
A["Open Settings: Schedule on this device"] --> B["Switch Minimise weekends on or off"]
B --> C{"Current zoom uses individual day columns with room to narrow weekends?"}
C -->|Yes| D["Setting controls weekend widths; all dates stay visible"]
C -->|No| E["Column widths stay the same"]
```

## Code flow

```mermaid
flowchart TD
  read["Runtime reads the minimiseWeekends device preference"] --> view["SettingsView passes it to ScheduleViewSection"]
  view --> setter["SwitchField calls setMinimiseWeekends"]
  setter --> pref["Runtime attempts localStorage persistence, then publishes the preference"]
  pref --> viewport["useSchedulerViewport resolves column fit for current zoom"]
  viewport --> branch{"Preference on, per-day columns and a narrower weekend width?"}
  branch -->|yes| narrow["buildColumnGeometry uses narrower weekend columns"]
  branch -->|no| uniform["Keep the normal fit without special weekend narrowing"]
```

**Code references:** [SettingsView.tsx:89](../../../apps/frontend/src/components/settings/SettingsView.tsx#L89) · [ScheduleViewSection](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx#L95) · [runtimeSlice.ts:173](../../../apps/frontend/src/store/slices/runtimeSlice.ts#L173) · [displayPrefs.ts:205](../../../apps/frontend/src/lib/displayPrefs.ts#L205) · [useSchedulerViewport.ts:101](../../../apps/frontend/src/components/scheduler/useSchedulerViewport.ts#L101) · [columnGeometry.ts:232](../../../apps/frontend/src/components/scheduler/columnGeometry.ts#L232)
