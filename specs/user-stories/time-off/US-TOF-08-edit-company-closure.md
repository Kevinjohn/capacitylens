# US-TOF-08 — Edit a company closure

As an Editor, I want to update a company closure so that its name and dates reflect the current company calendar.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Time off → Company closures → Edit on a visible closure

**Documentation:** [time-off.md](../../docs/using/time-off.md)

**Source:** [ClosureForm.tsx](../../../apps/frontend/src/components/time-off/ClosureForm.tsx)

## Acceptance criteria

A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** and keeps the form open.

| Field | Control    | Required/default/conditions                                                                                        |
| ----- | ---------- | ------------------------------------------------------------------------------------------------------------------ |
| Name  | Text input | Required. Prefilled with the current name. At least 2 letters or digits. Up to 100 characters after normalization. |
| Start | Date input | Required. Prefilled with saved Start.                                                                              |
| End   | Date input | Required. Prefilled with saved End. Cannot precede Start.                                                          |

- A closure is one inclusive company-calendar span. The form has no Resource or Repeat fields.
- If you move **Start** past **End**, **End** moves to the same date. An equal or later **End** stays in place. Editing **End** never changes **Start**.
- The Schedule band and capacity change apply to people and placeholders, including dates with personal absences. The edited closure can leave the forward list.

## User flow

```mermaid
flowchart TD
  Entry["Open Edit closure in Time off → Company closures"] --> Form["Set a name and literal Start and End dates"]
  Form -->|Move Start past End| Align["Move the end to the new start"]
  Align --> Form
  Form -->|Footer Cancel| Closed["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Check["Check the fields"]
  Check -->|invalid| Error["Correct the marked fields"]
  Check -->|stale| Stale["Reopen to edit the latest version"]
  Check -->|unchanged| Closed
  Check -->|accepted| Saved["Closure band and tracked capacity reflect the saved span"]
  Check -->|refused| Refused["See the error and keep the draft"]
  Check -->|unconfirmed| Unknown["Check whether the closure saved"]
```

## Code flow

```mermaid
flowchart TD
  Row["ClosureItems Edit for planning writers"] --> Form["ClosureForm prefills opening row"]
  Form -->|Edit start date| Align["ClosureForm uses createDateRangeStartChange to advance only an earlier valid end"]
  Align --> Form
  Form -->|Escape or outside| Dirty{"Draft dirty?"}
  Dirty -->|yes| Warn["Show unsaved-changes warning and keep form open"]
  Dirty -->|no| Close
  Form -->|Footer Cancel| Close["Dismiss form; a dispatched save may finish"]
  Form --> Check["useEditSubmit runs prepareSave before checking opening row"]
  Check -->|invalid| Field["Field error"]
  Check -->|stale row| Stale["Stale form error; close and reopen"]
  Check -->|valid and current| Diff["updateClosure → buildClosureUpdate"]
  Diff -->|no diff| Close
  Diff -->|changes| Send["closure.update carries expectedUpdatedAt; disable Save while pending"]
  Send --> Commit["The planning transaction checks live write access; writeEntity checks the opening row timestamp and fields"]
  Commit -->|accepted receipt| List["Close; buildClosureList may omit changed span"]
  Commit -->|known refusal| Error["Form error; release pending guard; stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Canonical read may show edited closure; no replay"]
```

**Save** is disabled while pending. Footer **Cancel** stays enabled and dismisses the form. A dispatched write can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open. `closure.update` stores literal Start and End calendar values. Display follows the company date style. The edit timestamp is a version precondition. The list only shows a closure whose end overlaps the current company week or later. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) traces write acknowledgement and recovery.

**Code references:** [Start-date change](../../../apps/frontend/src/components/common/fields/createDateRangeStartChange.ts) ·

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [CompanyClosureSection.tsx](../../../apps/frontend/src/components/time-off/CompanyClosureSection.tsx#L28)
- [ClosureForm.tsx](../../../apps/frontend/src/components/time-off/ClosureForm.tsx#L74)
- [ClosureForm.tsx](../../../apps/frontend/src/components/time-off/ClosureForm.tsx#L103)
- [useEditSubmit.ts](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44)
- [planningActions.ts](../../../apps/frontend/src/store/planningActions.ts#L521)
- [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L267)
- [entity_write_service.ts](../../../apps/backend/app/services/planning/entity_write_service.ts#L72)
- [timeOffView.ts](../../../apps/frontend/src/components/time-off/timeOffView.ts#L24)
