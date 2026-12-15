# US-TOF-02 — Edit a time-off entry

As an Editor, I want to edit one time-off entry so that its dates and type stay current without changing other occurrences.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Time off → Personal time off → dated row Edit button
**Documentation:** [time-off.md](../../docs/using/time-off.md)
**Source:** [TimeOffForm.tsx](../../../apps/frontend/src/components/time-off/TimeOffForm.tsx), [TimeOffRepeatFields.tsx](../../../apps/frontend/src/components/time-off/TimeOffRepeatFields.tsx)

## Acceptance criteria

A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** and keeps the form open.

| Field    | Control    | Required/default/conditions                                                                                                                                                                    |
| -------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resource | Select     | Required. Prefilled with saved resource. Active people and enabled placeholders are available. A selected active placeholder is retained if its feature is off. External parties are excluded. |
| Start    | Date input | Required; prefilled with the saved start date                                                                                                                                                  |
| End      | Date input | Required; prefilled with the saved end date; cannot precede Start                                                                                                                              |
| Type     | Select     | Prefilled with the saved type; options Holiday, Sick, Unpaid or Other                                                                                                                          |
| Note     | Text input | Optional, up to 1,000 characters. Effective Owners and Admins receive the current value and can clear it. Editor saves preserve the stored note.                                               |

- **Save** and the editors are disabled while the request is pending. Footer **Cancel** remains enabled. A dispatched request can still settle.
- If you move **Start** past **End**, **End** moves to the same date. An equal or later **End** stays in place. Editing **End** never changes **Start**.
- An accepted Save changes this entry only. Start and End are inclusive calendar dates. Working days, other time off and closures leave them as entered. An edit that ends before the current company week can leave the forward list.
- When both dates form a valid range, the form shows the inclusive calendar-day count beneath them and updates it as the dates change.

## User flow

```mermaid
flowchart TD
  Row["Choose Edit on a personal time-off entry"] --> Form["Update the permitted fields"]
  Form -->|Move Start past End| Align["Move the end to the new start"]
  Align --> Form
  Form -->|Cancel| Closed["Discard the unsent draft"]
  Form -->|Save| Check["Check the fields and the opening entry"]
  Check -->|invalid| Field["Correct the marked field"]
  Check -->|stale| Stale["Reopen to edit the latest version"]
  Check -->|unchanged| Closed
  Check -->|accepted| Saved["One entry changes; other occurrences remain"]
  Check -->|refused| Error["See error and keep the draft"]
  Check -->|unconfirmed| Unknown["Check whether the entry changed"]
```

## Code flow

```mermaid
flowchart TD
  Row["TimeOffList date-specific Edit for planning writers"] --> Form["TimeOffForm captures opening row and prefills draft"]
  Form -->|Edit start date| Align["TimeOffForm uses createDateRangeStartChange to advance only an earlier valid end"]
  Align --> Form
  Form -->|Escape or outside| Dirty{"Draft dirty?"}
  Dirty -->|yes| Warn["Show unsaved-changes warning and keep form open"]
  Dirty -->|no| Close
  Form -->|Cancel| Close["Dismiss form"]
  Form --> Prep["useEditSubmit runs prepareTimeOffSave"]
  Prep -->|invalid| Field["Field error, draft stays open"]
  Prep -->|valid| Stale{"Opening row still current?"}
  Stale -->|no| Reopen["Stale error; close and reopen to edit"]
  Stale -->|yes| Diff["updateTimeOff → buildTimeOffUpdate"]
  Diff -->|no diff| Close
  Diff -->|changes| Send["timeOff.update with expectedUpdatedAt"]
  Send --> Commit["commit checks live write access and company revision; writeEntity checks row timestamp and fields"]
  Commit -->|accepted receipt| Close
  Commit -->|known refusal| Error["Form error; release pending guard; stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Canonical read may show edited row; reset history without replay"]
```

An Editor patch omits the protected note. Owners and Admins can change or clear it. Repeat controls are absent on edit. The opening `updatedAt` is a version precondition. Start and End are stored as company calendar dates and display in company date style. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) traces shared write recovery.

**Code references:** [Start-date change](../../../apps/frontend/src/components/common/fields/createDateRangeStartChange.ts) ·

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [TimeOffList.tsx](../../../apps/frontend/src/components/time-off/TimeOffList.tsx#L119)
- [TimeOffForm.tsx](../../../apps/frontend/src/components/time-off/TimeOffForm.tsx#L69)
- [TimeOffForm.tsx](../../../apps/frontend/src/components/time-off/TimeOffForm.tsx#L101)
- [timeOffFormSubmission.ts](../../../apps/frontend/src/components/time-off/timeOffFormSubmission.ts#L151)
- [useEditSubmit.ts](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44)
- [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L264)
- [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L250)
- [entity_write_service.ts](../../../apps/backend/app/services/planning/entity_write_service.ts#L80)
- [restricted_fields.ts](../../../apps/backend/app/services/planning/restricted_fields.ts#L30)
- [TimeOffList.test.tsx](../../../apps/frontend/src/components/time-off/TimeOffList.test.tsx#L447)
