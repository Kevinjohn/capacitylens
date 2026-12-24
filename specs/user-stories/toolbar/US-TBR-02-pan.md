# US-TBR-02 — Pan a week back / forward

As a company member, I want to pan one week backward or forward so that I can move through the schedule in manageable steps.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [Change the weeks on screen](../../docs/using/read-the-schedule.md#change-the-weeks-on-screen)

**Source:** [SchedulerToolbar.tsx](../../../apps/frontend/src/components/scheduler/SchedulerToolbar.tsx)

## Acceptance criteria

- **Prev** ("Back one week") and **Next** ("Forward one week") move the schedule window by seven days, after which the view re-anchors to the configured week start.
- The icon-only controls are named **Prev** and **Next** for assistive technology. Visible-window utilisation updates from loaded data with no new planning request from the pan.

## User flow

```mermaid
flowchart TD
  A["Viewer selects Prev or Next"]
  B["The timeline moves one week"]
  C["The left edge aligns with the configured week start"]
  A --> B
  B --> C
```
