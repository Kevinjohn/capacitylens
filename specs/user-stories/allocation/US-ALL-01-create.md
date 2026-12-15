# US-ALL-01 — Create an allocation via the dialog

As an Editor, I want to book an activity onto a resource for a date range so that the Schedule shows the assigned work and its capacity.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Schedule (`/`) → Work mode → row **+**, or click/draw on an eligible lane
**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)
**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx), [AllocationScheduleFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx)

## Acceptance criteria

| Field               | Control           | Required/default/conditions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Assignee            | Resource context  | Required; fixed by the resource row or lane used to open create; create has no Assignee select                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Project             | Select            | Defaults to Internal or the bound placeholder project. Offers Internal, No specific project and active projects sorted by client and name. A bound placeholder fixes the Project. Changing Project or choosing a bound placeholder clears Activity.                                                                                                                                                                                                                                                                      |
| Activity            | Select            | Required. Starts empty. Internal offers Internal activities. No specific project offers All projects activities. A named project offers its Project-specific activities and All projects activities. Only All projects can save a separate named-project attribution. In a named project the picker groups All projects before Project-specific, then sorts by label. Duplicate names may show phase or other context. With no activities to offer, the list shows one disabled "No activities for that project" option. |
| Task                | Text input        | Optional; initially blank; up to 100 characters; shown only when the company enables Show task field in schedule                                                                                                                                                                                                                                                                                                                                                                                                         |
| Start               | Date input        | Required. Seeded from the entry date, otherwise company Today.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| End                 | Date input        | Required in Hours mode and for external resources. Defaults to the seeded end date, otherwise Today.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Hours / day         | Select            | Hours mode, not for external resources; 1 h, 2 h - quarter day, 4 h - half day or 8 h - full day; defaults from the entry point’s scheduled hours, otherwise 8 h                                                                                                                                                                                                                                                                                                                                                         |
| Days of work        | Number input      | Days mode, not for external resources; required; greater than 0; 0.5 step; defaults from scheduled hours in the seed span, or from the seeded day count if scheduled hours are zero                                                                                                                                                                                                                                                                                                                                      |
| Days over           | Number input      | Days and Blocks modes, not for external resources; whole number from 1 up to 36,500; defaults from the entry point’s span (1 for a single day); lower maximum near the end of the supported date domain; disabled when the resource has no effective working days and Ignore working days is off                                                                                                                                                                                                                         |
| Repeat              | Select            | Create only; defaults to Doesn’t repeat; Weekly, Every 2 weeks, Every 3 weeks, Every 4 weeks or Monthly                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Repeat until        | Date input        | Create only; required when repeating; suggested as the end of the second calendar month after Start; from the later of Today and Start through at most six calendar months after Start, within the supported date range. Must allow at least one later occurrence.                                                                                                                                                                                                                                                       |
| Status              | Segmented control | Confirmed by default; Confirmed, Tentative or Completed                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Note                | Text input        | Optional, up to 1,000 characters. Starts blank.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Ignore working days | Checkbox          | Unchecked by default; hidden for external resources; never bypasses time off                                                                                                                                                                                                                                                                                                                                                                                                                                             |

- In Hours mode or for an external resource, if you move **Start** past **End**, **End** moves to the same date. An equal or later **End** stays in place. Editing **End** never changes **Start**. Days and Blocks use **Days over** with a derived end-date hint instead of an **End** field.
- Save checks the fields and requires the start to be available and on an effective working day. A row + seed can fail this check. Some start or fixed-assignee errors appear in the form alert without marking a control. A successful single save creates the allocation and closes the form after an accepted receipt. A provisional bar can appear while the request is pending.
- A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** in the form and keeps the editor open.

## User flow

```mermaid
flowchart TD
  Entry["Open New allocation from row + or an eligible lane gesture"] --> Form["Enter an activity, dates and booking details"]
  Form -->|Hours or external: move Start past End| Align["End moves to the new Start date"]
  Align --> Form
  Form -->|Hours or external: move End| Form
  Form -->|Days or Blocks| Counted["Set Days over; review the derived end-date hint"]
  Counted --> Form
  Form -->|Cancel| Closed["Discard the unsent draft"]
  Form -->|Save| Valid{"Fields and first placement pass?"}
  Valid -->|no| Field["Read the form error, correct the draft and retry"]
  Valid -->|yes| Wait["Wait for save; single booking can appear as a pending bar"]
  Wait -->|write blocked locally| Blocked["The form stays open without a save advisory"]
  Wait -->|accepted| Saved["Close form and show booking and any warning"]
  Wait -->|refused| Error["See error and keep the draft"]
  Wait -->|unconfirmed| Unknown["Check whether the booking saved before trying again"]
  Saved -->|follow-up read fails| Refresh["See read error and wait for a successful refresh to resume editing"]
```

## Code flow

```mermaid
flowchart TD
  Row["ResourceActions Work-mode row +"] --> Seed["SchedulerDialog seeds AllocationDialog"]
  Draw["openDrawDialog receives Work-mode lane gesture"] -->|accepted start| Seed
  Seed --> Form["AllocationDialog shows the seeded draft"]
  Form -->|Hours or external: edit Start past End| Align["DateRangeFields and createDateRangeStartChange advance End to Start"]
  Align --> Form
  Form -->|Hours or external: edit End| Form
  Form -->|Days or Blocks: edit span| Counted["CountedSpanFields updates Days over and its derived end hint"]
  Counted --> Form
  Form -->|Cancel| Cancelled["Close without dispatch"]
  Form -->|Save| Check["createAllocationIntents parses draft and checks first placement"]
  Draw -->|blocked| NoDialog["No dialog"]
  Check -->|invalid| Field["Field or form-level error; keep draft"]
  Check -->|repeat selected| Repeat["addRepeatedAllocation follows the repeat write flow"]
  Check -->|single allocation| Prepare["addAllocation checks local read-only access"]
  Prepare -->|read-only| Blocked["Keep form open without an advisory or request"]
  Prepare -->|write access| Ready["Build allocation.create and check sender readiness"]
  Ready -->|local refusal| LocalError["Form error, no request"]
  Ready -->|ready| Send["Send allocation.create"]
  Send --> Pending["applyPendingVisualOverlay supplies a provisional or marked create bar"]
  Send --> Write["AllocationIntentService.create validates placement and writes the row in the shared transaction"]
  Write -->|accepted receipt| End["Close form and show any advisory"]
  Write -->|refused or unconfirmed| Refusal["Report form error; shared write flow owns recovery"]
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) owns dispatch, accepted-receipt refresh, refusal and unconfirmed outcomes. Repeat cutoff errors are shown on the client before transport. A valid draft may still meet a server conflict or another refusal. The repeat branch continues in [US-ALL-09](US-ALL-09-repeat-creation.md).

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [SchedulerGridRow.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L95)
- [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L116)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L91)
- [DateRangeFields and AllocationSpanRow](../../../apps/frontend/src/components/scheduler/AllocationDialogFieldLayout.tsx#L21)
- [createDateRangeStartChange](../../../apps/frontend/src/components/common/fields/createDateRangeStartChange.ts)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L124)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L161)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L268)
- [allocationSlice.ts](../../../apps/frontend/src/store/slices/allocationSlice.ts#L80)
- [allocation_intent_service.ts](../../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L43)
- [entity_write_service.ts](../../../apps/backend/app/services/planning/entity_write_service.ts#L134)
