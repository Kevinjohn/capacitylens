# US-ALL-11 — Cancel allocation create or edit

As an Editor, I want to cancel an allocation form so that an unsaved draft is discarded.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** New allocation or Edit allocation dialog
**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)
**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx)

## Acceptance criteria

- The footer **Cancel** discards the unsent draft. Escape or outside dismissal closes a clean form. A dirty form warns and stays open. Ctrl-click outside or an open nested select or popover leaves the form open without dismissing it. Closing after dispatch leaves any pending allocation write to settle. Separately saved inline activities remain.

## User flow

```mermaid
flowchart TD
  Form["Open the create or edit form"] -->|Cancel before dispatch| Discard["Close and discard the unsent draft"]
  Form -->|Escape or outside| Dirty{"Draft changed?"}
  Dirty -->|clean| Discard
  Dirty -->|dirty| Warn["See unsaved-changes warning; form stays open"]
  Form -->|Cancel after dispatch| Pending["Close form; a dispatched write can still settle"]
```
