# US-TOF-01 — Book time off for a resource

As an Editor, I want to record personal time off so that the affected dates reduce the resource’s available capacity.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Time off → **Add time off**, or Schedule → Time off mode → eligible row **+** or an accepted lane gesture
**Documentation:** [time-off.md](../../docs/using/time-off.md)
**Source:** [TimeOffForm.tsx](../../../apps/frontend/src/components/time-off/TimeOffForm.tsx), [TimeOffRepeatFields.tsx](../../../apps/frontend/src/components/time-off/TimeOffRepeatFields.tsx)

## Acceptance criteria

A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** and keeps the form open.

| Field        | Control    | Required/default/conditions                                                                                                                                                                                                       |
| ------------ | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resource     | Select     | Required. Blank on the Time off page; Schedule seeds the selected resource. Active people and enabled placeholders are available. A selected active placeholder is retained if its feature is off. External parties are excluded. |
| Start        | Date input | Required; defaults to today unless the entry point supplies a date                                                                                                                                                                |
| End          | Date input | Required; defaults to today unless the entry point supplies a date; cannot precede Start                                                                                                                                          |
| Type         | Select     | Defaults to Holiday; options Holiday, Sick, Unpaid or Other                                                                                                                                                                       |
| Repeat       | Select     | Defaults to Doesn’t repeat. See [time-off repeat](US-TOF-07-repeat-time-off.md) for the pattern choices, labels and preview.                                                                                                      |
| Repeat until | Date input | Required when repeating. See [time-off repeat](US-TOF-07-repeat-time-off.md) for defaults and limits.                                                                                                                             |
| Note         | Text input | Optional and blank initially, up to 1,000 characters. Editable for effective Owners and Admins.                                                                                                                                   |

- A single Save records an inclusive calendar span. Working days, other time off and closures leave these dates as entered. A Schedule draw uses separate gesture checks before opening the form.
- If you move **Start** past **End**, **End** moves to the same date. An equal or later **End** stays in place. Editing **End** never changes **Start**.
- When both dates form a valid range, the form shows the inclusive calendar-day count beneath them and updates it as the dates change.
- An accepted entry appears in the forward list when it ends on or after the start of the current company week and its resource is visible.

## User flow

```mermaid
flowchart TD
  Page["Choose Add time off on the Time off page"] --> Form["Start with no resource and company Today for both dates"]
  Schedule["In Time off mode, use row + or draw on an eligible lane"] -->|draw blocked or cancelled| None["No form opens"]
  Schedule -->|row + or accepted draw| Seed["Open with resource and date span prefilled"]
  Form --> Edit["Choose resource, dates and type"]
  Seed --> Edit
  Edit -->|Move Start past End| Align["Move the end to the new start"]
  Align --> Edit
  Edit -->|Footer Cancel| Cancel["Dismiss the form; a dispatched save may finish"]
  Edit -->|choose a repeat| Repeat["Review time-off repeat options"]
  Edit -->|Save one entry| Send["Validate fields and submit"]
  Send -->|write blocked locally| Blocked["Keep the form open"]
  Send -->|accepted| Done["Close form; eligible entry appears in the forward list and Schedule"]
  Send -->|invalid or refused| Error["Review the error and keep the draft"]
  Send -->|unconfirmed| Unknown["Check whether the entry already exists"]
```

## Code flow

```mermaid
flowchart TD
  Page["TimeOffList Add time off with planning write access"] --> Form["TimeOffForm initializes resource and dates"]
  Row["ResourceActions + in Time off mode"] -->|non-external, visible left edge| Form
  Draw["Time off lane gesture → openDrawDialog"] -->|allowed start| Form
  Draw -->|blocked or cancelled| Noop["No form or request"]
  Form -->|Edit start date| Align["TimeOffForm uses createDateRangeStartChange to advance only an earlier valid end"]
  Align --> Form
  Form -->|Escape or outside| Dirty{"Draft dirty?"}
  Dirty -->|yes| Warn["Show unsaved-changes warning and keep form open"]
  Dirty -->|no| Dismiss
  Form -->|Footer Cancel| Dismiss["Dismiss form; a dispatched save may finish"]
  Form --> Check["useEditSubmit runs prepareTimeOffSave"]
  Check -->|invalid| Field["Field error, draft stays open"]
  Check -->|one-off| Persist["persistNewTimeOff calls addTimeOff"]
  Check -->|repeat| Repeat["Follow US-TOF-07"]
  Persist -->|blocked| Keep["useEditSubmit keeps draft open"]
  Persist -->|ready to send timeOff.create| Commit["commit checks live write access and revision; writeEntity validates resource, range and restricted note"]
  Commit -->|accepted receipt| Close["Clear form; list can show entry when end overlaps the company week or later"]
  Commit -->|known refusal| Error["Form error and release submit guard; stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Canonical read may show entry; reset history without replay"]
```

**Save** and the editors, including Repeat controls, are disabled while pending. Footer **Cancel** stays enabled and dismisses the form. A dispatched write can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) traces the shared transaction and refresh outcomes. [Lane drawing](../scheduler/US-SCH-03-draw-time-off.md) and [row quick-create](../scheduler/US-SCH-17-row-quick-create.md) trace the Schedule entry. The repeat path continues in [US-TOF-07](US-TOF-07-repeat-time-off.md).

**Code references:** [Start-date change](../../../apps/frontend/src/components/common/fields/createDateRangeStartChange.ts) ·

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [TimeOffList.tsx](../../../apps/frontend/src/components/time-off/TimeOffList.tsx#L173)
- [SchedulerGridRow.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L95)
- [SchedulerGrid.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L116)
- [TimeOffForm.tsx](../../../apps/frontend/src/components/time-off/TimeOffForm.tsx#L154)
- [timeOffFormSubmission.ts](../../../apps/frontend/src/components/time-off/timeOffFormSubmission.ts#L151)
- [useEditSubmit.ts](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44)
- [time_off_intent_service.ts](../../../apps/backend/app/services/planning/handlers/time_off_intent_service.ts#L22)
- [restricted_fields.ts](../../../apps/backend/app/services/planning/restricted_fields.ts#L30)
- [timeOffView.ts](../../../apps/frontend/src/components/time-off/timeOffView.ts#L41)
