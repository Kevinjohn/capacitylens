# US-TOF-06 — Record a named company closure

As an Editor, I want to record a company-wide closure so that people and placeholders share the same unavailable dates.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Time off → Company closures → Add closure
**Documentation:** [time-off.md](../../docs/using/time-off.md)
**Source:** [ClosureForm.tsx](../../../apps/frontend/src/components/time-off/ClosureForm.tsx)

## Acceptance criteria

A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** and keeps the form open.

| Field | Control    | Required/default/conditions                                                                     |
| ----- | ---------- | ----------------------------------------------------------------------------------------------- |
| Name  | Text input | Required. Starts blank. At least 2 letters or digits. Up to 100 characters after normalization. |
| Start | Date input | Required. Defaults to company Today.                                                            |
| End   | Date input | Required. Defaults to company Today and cannot precede Start.                                   |

- **Save** and the editors are disabled while a save is pending. Footer **Cancel** stays enabled, and a dispatched request can still settle.
- If you move **Start** past **End**, **End** moves to the same date. An equal or later **End** stays in place. Editing **End** never changes **Start**.
- A closure is one inclusive company-calendar span. The form has no Resource or Repeat fields.
- The Schedule band and capacity change apply to people and placeholders, including dates with personal absences. Closure appears in the forward list when its end reaches the company week.

## User flow

```mermaid
flowchart TD
  Entry["Open Add closure in Time off → Company closures"] --> Form["Set a name and literal Start and End dates"]
  Form -->|Move Start past End| Align["Move the end to the new start"]
  Align --> Form
  Form -->|Cancel| Closed["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Check["Check the fields"]
  Check -->|invalid| Error["Correct the marked fields"]
  Check -->|blocked| Keep["Keep the form open"]
  Check -->|accepted| Saved["Closure band and tracked capacity reflect the saved span"]
  Check -->|refused| Refused["See the error and keep the draft"]
  Check -->|unconfirmed| Unknown["Check whether the closure saved"]
```

## Code flow

```mermaid
flowchart TD
  List["CompanyClosureSection Add closure with planning write access"] --> Form["ClosureForm seeds blank name and company Today dates"]
  Form -->|Edit start date| Align["ClosureForm uses createDateRangeStartChange to advance only an earlier valid end"]
  Align --> Form
  Form -->|Escape or outside| Dirty{"Draft dirty?"}
  Dirty -->|yes| Warn["Show unsaved-changes warning and keep form open"]
  Dirty -->|no| Close
  Form -->|Cancel| Close["Dismiss form"]
  Form --> Check["useEditSubmit calls prepareSave"]
  Check -->|invalid| Field["Form error, no request"]
  Check -->|valid| Prepare["addClosure checks local read-only access"]
  Prepare -->|read-only| Keep["useEditSubmit keeps draft open"]
  Prepare -->|write access| Send["Prepare closure.create and pass it to sendPlanningIntent"]
  Send -->|local readiness error| LocalError["Form error, no request"]
  Send -->|dispatched| Commit["commit checks live write access and revision; writeEntity persists one literal inclusive span"]
  Commit -->|accepted receipt| Project["Dismiss form; recompute closure band and capacity for people and placeholders"]
  Commit -->|known refusal| Error["Form error; release pending guard; stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Canonical read may show closure; reset history without replay"]
```

`closure.create` stores literal Start and End calendar values. Display follows the company date style. The list only shows a closure whose end overlaps the current company week or later. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) traces write acknowledgement and recovery.

**Code references:** [Start-date change](../../../apps/frontend/src/components/common/fields/createDateRangeStartChange.ts) ·

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [CompanyClosureSection.tsx](../../../apps/frontend/src/components/time-off/CompanyClosureSection.tsx#L56)
- [ClosureForm.tsx](../../../apps/frontend/src/components/time-off/ClosureForm.tsx#L74)
- [ClosureForm.tsx](../../../apps/frontend/src/components/time-off/ClosureForm.tsx#L103)
- [useEditSubmit.ts](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44)
- [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L286)
- [closure_intent_service.ts](../../../apps/backend/app/services/planning/handlers/closure_intent_service.ts#L21)
- [timeOffView.ts](../../../apps/frontend/src/components/time-off/timeOffView.ts#L24)
- [availability.ts](../../../packages/shared/src/lib/capacity/availability.ts#L83)
- [ClosureForm.test.tsx](../../../apps/frontend/src/components/time-off/ClosureForm.test.tsx#L52)
