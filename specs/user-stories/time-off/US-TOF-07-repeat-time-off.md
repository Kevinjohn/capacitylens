# US-TOF-07 — Create repeated personal time off

As an Editor, I want to create a finite batch of repeating time-off entries so that regular time off can be recorded in one form.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Time off → **Add time off**, or Schedule → Time off mode → eligible row **+** or an accepted lane gesture
**Documentation:** [time-off.md](../../docs/using/time-off.md)
**Source:** [TimeOffRepeatFields.tsx](../../../apps/frontend/src/components/time-off/TimeOffRepeatFields.tsx), [timeOffFormSubmission.ts](../../../apps/frontend/src/components/time-off/timeOffFormSubmission.ts)

## Acceptance criteria

| Field        | Control    | Required/default/conditions                                                                                                                                                                                                                                                                                                                                         |
| ------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repeat       | Select     | Defaults to Doesn’t repeat. Options are Weekly, Every 2 weeks, Every 3 weeks, Every 4 weeks, Monthly on day {day} and Monthly on the last {weekday}. Without Start, the monthly labels read Monthly on the same date and Monthly on the last matching weekday.                                                                                                      |
| Repeat until | Date input | Required when repeating. Minimum Start. Defaults to the end of the eleventh calendar month after Start’s month and follows Start while it remains an untouched suggestion; after manual editing it stays fixed. Capped at the same month-end, subject to the supported date range. Includes any start on the cutoff and must produce at least one later occurrence. |

- Monthly on the last {weekday} requires Start to be that month's last matching weekday.
- A valid preview shows **Creates {count} entries. Final entry: {range}.** **Show all dates** expands every generated range using the company date style. A final entry can end after the cutoff.
- Saving creates independent literal dated entries with no series field. Each can be edited or deleted separately. **Save** and the editors are disabled while the request is pending. Footer **Cancel** remains enabled, and a dispatched request can still settle.

## User flow

```mermaid
flowchart TD
  Page["Add time off from the Time off page"] --> Form["Choose resource, dates and a repeat pattern"]
  Schedule["Open from eligible Schedule row + or lane gesture in Time off mode"] --> Seed["Review the prefilled resource and date span"]
  Seed --> Form
  Form -->|Cancel| Closed["Dismiss the form; a dispatched save may finish"]
  Form -->|invalid pattern or cutoff| Field["Correct date or repeat fields"]
  Form -->|valid repeat| Preview["Review count and final entry"]
  Preview -->|Show all dates| Dates["Inspect every generated range"]
  Preview -->|Save| Send["Submit the batch"]
  Dates -->|Save| Send
  Send -->|local readiness error| LocalError["Form error, no request"]
  Send -->|write blocked locally| Blocked["Keep the form open"]
  Send -->|accepted| Done["Separate entries are created together"]
  Send -->|refused| Error["See error; keep the draft"]
  Send -->|unconfirmed| Unknown["Check whether the batch already exists"]
```

## Code flow

```mermaid
flowchart TD
  Entry["Writable TimeOffForm create from list, row + or accepted Time off draw"] --> Preview["useTimeOffRepeat projects counts and spans for TimeOffRepeatFields"]
  Preview -->|Escape or outside| Dirty{"Draft dirty?"}
  Dirty -->|yes| Warn["Show unsaved-changes warning and keep form open"]
  Dirty -->|no| Discard
  Preview -->|valid preview| Dates["TimeOffRepeatFields shows count, final entry and Show all dates"]
  Preview -->|Cancel| Discard["Dismiss form; a dispatched save may finish"]
  Preview --> Submit["useEditSubmit → prepareTimeOffSave → acceptRepeat"]
  Submit -->|invalid| Field["Field error; correct and retry"]
  Submit -->|valid| Prepare["addRepeatedTimeOff checks local read-only access"]
  Prepare -->|read-only| Keep["useEditSubmit keeps the draft open"]
  Prepare -->|write access| Send["Mint first ID; send timeOff.repeat"]
  Send -->|local readiness failure| Local["Form error, no request"]
  Send -->|dispatched| Commit["commit checks live write access and revision"]
  Commit --> Batch["TimeOffIntentService.repeat → writeRepeat writes first row, regenerates dates, mints later IDs and writes later rows"]
  Batch -->|accepted receipt| Close["Reconcile rows and close; eligible history stores one step"]
  Batch -->|known refusal| Error
  Commit -->|known refusal| Error["Rollback and form error; submit guard releases; stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Canonical read may show entries; reset history without replay"]
```

The client mints the first ID and the server mints the later occurrence IDs from the generated starts for the cutoff. Each occurrence keeps the original duration. The dates are independent of working patterns, other absences and closures. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers acknowledgement and recovery.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [TimeOffList.tsx](../../../apps/frontend/src/components/time-off/TimeOffList.tsx#L173)
- [SchedulerGridRow.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L95)
- [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L116)
- [useTimeOffRepeat.ts](../../../apps/frontend/src/components/time-off/useTimeOffRepeat.ts#L26)
- [TimeOffRepeatFields.tsx](../../../apps/frontend/src/components/time-off/TimeOffRepeatFields.tsx#L28)
- [Repeat persistence](../../../apps/frontend/src/components/time-off/timeOffFormSubmission.ts#L74)
- [acceptRepeat](../../../apps/frontend/src/components/time-off/timeOffFormSubmission.ts#L99)
- [prepareTimeOffSave](../../../apps/frontend/src/components/time-off/timeOffFormSubmission.ts#L150)
- [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L238)
- [time_off_intent_service.ts](../../../apps/backend/app/services/planning/handlers/time_off_intent_service.ts#L51)
- [scheduleHistory.ts](../../../apps/frontend/src/data/planning/scheduleHistory.ts)
- [TimeOffForm.repeat.test.tsx](../../../apps/frontend/src/components/time-off/TimeOffForm.repeat.test.tsx#L167)
