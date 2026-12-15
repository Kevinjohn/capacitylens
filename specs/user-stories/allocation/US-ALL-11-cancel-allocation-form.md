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

## Code flow

```mermaid
flowchart TD
  Dialog["SchedulerDialogHost mounts AllocationDialog with grid close callback"] --> Footer["AllocationFooter Cancel calls onClose"]
  Dialog --> Passive["FormDialog Escape or outside dismissal calls requestClose"]
  Passive -->|nested overlay or Ctrl outside press| IGNORE["Leave the form open"]
  Passive -->|clean| Close["useFormLifetimeClose closes grid dialog and unmounts local draft"]
  Passive -->|dirty| Notice["Unsaved-changes notice; keep dialog open"]
  Footer --> Close
  Close -->|draft unsent| None["No allocation mutation"]
  Close -->|write already dispatched| Pending["Planning cache can still reconcile the write"]
```

The separately saved inline activity survives allocation form dismissal.

**Code references:**

- [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L196)
- [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx#L24)
- [AllocationFooter.tsx](../../../apps/frontend/src/components/scheduler/AllocationFooter.tsx#L59)
- [dialogs.tsx](../../../apps/frontend/src/components/common/dialogs.tsx#L65)
- [dialogs.tsx](../../../apps/frontend/src/components/common/dialogs.tsx#L148)
- [useFormLifetimeClose.ts](../../../apps/frontend/src/hooks/useFormLifetimeClose.ts#L4)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L268)
