# US-ALL-02 — Edit an existing allocation

As an Editor, I want to change an allocation in place so that an updated plan keeps its existing booking.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Schedule (`/`) → Work mode → select a work bar to open Edit allocation
**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)
**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx), [AllocationScheduleFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx)

## Acceptance criteria

| Field               | Control           | Required/default/conditions                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assignee            | Select            | Required. Prefilled with the current resource. Offers active resources of enabled kinds plus the current assignee even when their kind is hidden.                                                                                                                                                                                                                                                                                           |
| Project             | Select            | Prefilled with the saved project scope. Offers Internal, No specific project and active projects sorted by client and name. A bound placeholder fixes the Project. Changing Project or choosing a bound placeholder clears Activity.                                                                                                                                                                                                        |
| Activity            | Select            | Required. Prefilled with the saved activity. Internal offers Internal activities. No specific project offers All projects activities. A named project offers its Project-specific activities and All projects activities. Only All projects can save a separate named-project attribution. In a named project the picker groups All projects before Project-specific, then sorts by label. Duplicate names may show phase or other context. |
| Task                | Text input        | Optional; up to 100 characters; shown only when the company enables Show task field in schedule; prefilled                                                                                                                                                                                                                                                                                                                                  |
| Start               | Date input        | Required. Prefilled with the saved start date.                                                                                                                                                                                                                                                                                                                                                                                              |
| End                 | Date input        | Required in Hours mode and for external resources. Prefilled with the saved end date.                                                                                                                                                                                                                                                                                                                                                       |
| Hours / day         | Select            | Hours mode, not for external resources; prefilled; 1 h, 2 h - quarter day, 4 h - half day or 8 h - full day                                                                                                                                                                                                                                                                                                                                 |
| Days of work        | Number input      | Days mode, not for external resources; required; greater than 0; 0.5 step; prefilled                                                                                                                                                                                                                                                                                                                                                        |
| Days over           | Number input      | Days and Blocks modes, not for external resources; prefilled; whole number from 1 up to 36,500; lower maximum near the end of the supported date domain; disabled when the resource has no effective working days and Ignore working days is off                                                                                                                                                                                            |
| Status              | Segmented control | Prefilled with the saved status; Confirmed, Tentative or Completed                                                                                                                                                                                                                                                                                                                                                                          |
| Note                | Text input        | Optional, up to 1,000 characters. Prefilled with the saved note. Entering a replacement saves it. Clearing the field leaves the saved note unchanged.                                                                                                                                                                                                                                                                                       |
| Ignore working days | Checkbox          | Prefilled with the saved value; hidden for external resources                                                                                                                                                                                                                                                                                                                                                                               |

- In Hours mode or for an external resource, if you move **Start** past **End**, **End** moves to the same date. An equal or later **End** stays in place. Editing **End** never changes **Start**.
- Save checks the form’s opening company and row timestamp. A stale draft must be reopened. Edits keeping the same assignee skip the first-working-day and time-off/closure start checks. An unrelated Days or Blocks edit preserves the saved end when the inputs that determine the span stay the same. Changing dates or Ignore working days can still fail the server’s availability bounds check. Cancel discards an unsent draft.
- A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** in the form and keeps the editor open.

## User flow

```mermaid
flowchart TD
  Bar["Select a work bar in Work mode to open Edit allocation"] --> Form["Change the booking"]
  Form -->|Hours or external: move Start past End| Align["End moves to the new Start date"]
  Align --> Form
  Form -->|Hours or external: move End| Form
  Form -->|Days or Blocks| Counted["Set Days over; review the derived end-date hint"]
  Counted --> Form
  Form -->|Cancel| Closed["Discard the unsent draft"]
  Form -->|Save| Check{"Draft current and field values valid?"}
  Check -->|stale| Reopen["Reopen to edit current values"]
  Check -->|invalid| Field["Correct the marked field"]
  Check -->|no changes| Closed
  Check -->|changes| Wait["Proposed dates, assignee or hours can appear on the pending bar"]
  Wait -->|accepted| Saved["Close and show saved booking and any warning"]
  Wait -->|refused| Refused["Read the error and keep the draft"]
  Wait -->|unconfirmed| Unknown["Check whether the booking changed before trying again"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```

## Code flow

```mermaid
flowchart TD
  Bar["AllocationBar activation in Work mode"] --> Draft["useAllocationDialogInputs captures company context and opening row timestamp"]
  Draft --> Form["AllocationDialog shows the saved values"]
  Form -->|Hours or external: edit Start past End| Align["DateRangeFields and createDateRangeStartChange advance End to Start"]
  Align --> Form
  Form -->|Hours or external: edit End| Form
  Form -->|Days or Blocks: edit span| Counted["CountedSpanFields updates Days over and its derived end hint"]
  Counted --> Form
  Form -->|Cancel or projected row disappears| Close["Close form"]
  Form -->|Save| Submit["createAllocationIntents checks canEdit and opening draft basis"]
  Submit -->|stale| Stale["Keep form open with reopen error"]
  Submit -->|current| Validate["parseAllocationIntentDraft; recheck start for changed assignee"]
  Validate -->|invalid| Field["Field error; keep draft"]
  Validate -->|valid| Update["updateAllocation → buildAllocationUpdate"]
  Update -->|unchanged diff| Close
  Update -->|changes| Send["updateAllocation attaches the form's openedUpdatedAt to allocation.update"]
  Send --> Pending["applyPendingVisualOverlay draws the proposed update"]
  Send --> Writer["AllocationIntentService.update validates and writes the scoped row"]
  Writer -->|accepted receipt| Saved["Close form and show any advisory"]
  Writer -->|refused or unconfirmed| Refusal["Report form error; shared write flow owns recovery"]
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers receipt reconciliation, including an accepted change whose canonical refresh fails. The form captures `openedUpdatedAt`; `saveDraft` passes it through `updateAllocation`, which sends it with the typed intent (falling back to the current row timestamp when absent). The planning cache carries it into the mutation, and the server checks it before writing. If an earlier queued write changes this row, the cache advances the queued expected timestamp to that write's returned timestamp. This matches the per-row concurrency decision. The update omits blank Note values, so the diff keeps the saved Note.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L200)
- [useAllocationDialogState.ts](../../../apps/frontend/src/components/scheduler/useAllocationDialogState.ts#L54)
- [DateRangeFields](../../../apps/frontend/src/components/scheduler/AllocationDialogFieldLayout.tsx#L44)
- [createDateRangeStartChange](../../../apps/frontend/src/components/common/fields/createDateRangeStartChange.ts)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L164)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L224)
- [planningActions.ts](../../../apps/frontend/src/store/planningActions.ts#L385)
- [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L209)
- [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts#L701)
- [planningCache.ts queued timestamp chaining](../../../apps/frontend/src/data/planning/planningCache.ts#L204)
- [planningSessionSlice.ts](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L153)
- [entity_write_service.ts](../../../apps/backend/app/services/planning/entity_write_service.ts#L76)
- [allocation.db.spec.ts](../../../e2e/allocation.db.spec.ts#L273)
