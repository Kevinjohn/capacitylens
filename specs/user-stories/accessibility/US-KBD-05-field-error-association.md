# US-KBD-05 — Associate validation errors with fields

As a screen-reader user, I want invalid fields connected to their error messages so that I can locate and correct them.

**Status:** Current

**Access:** Owner, Admin, Editor; forms accessible to Viewer remain read-only

**Entry:** Invalid form control and its validation message

**Documentation:** [Help](../../docs/using/help.md)

**Source:** [useFieldError.ts](../../../apps/frontend/src/hooks/useFieldError.ts)

## Acceptance criteria

- Supported field-level validation sets `aria-invalid` on the control and associates the visible error with `aria-describedby`. Generic save failures show a form-level alert.
- Forms that call `useFieldErrorFocus`, including AllocationDialog, Time off and Company closure, try to focus the associated control or a form-level alert. Allocation creation can show a start-availability or fixed-assignee error without a matching control. The message appears, and focus stays where it was. Those three forms clear the error when the form is edited. Resource and External editors use error association and show the draft after refusal. Their form wiring does not automatically clear the error as the user types.

## User flow

```mermaid
flowchart TD
  SUBMIT["Submit a supported form with an invalid field"] --> FIELD["Find the marked control and its associated error"]
  FIELD -->|Form has automatic focus| FOCUS["Focus is moved to the error target"]
  FIELD --> CORRECT["Correct the input and submit again"]
  SUBMIT -->|Start or fixed-assignee error without a matching control| MESSAGE["Read the visible error. Focus stays where it was"]
  MESSAGE --> CORRECT
  FOCUS --> CORRECT
  CORRECT -->|Form clears on edit| CLEAR["Error clears when input changes"]
  CORRECT -->|Form checks again on submit| SAVE["The next validation determines the result"]
  SUBMIT -->|Generic save failure| ALERT["Read the form-level alert"]
```

## Code flow

```mermaid
flowchart TD
  FORM["AllocationDialog, TimeOffForm, ClosureForm, ResourceForm or ExternalForm validates draft"] --> FAIL["useFieldError.fail stores message and optional field key"]
  SAVE["useEditSubmit catches a generic save failure"] --> FAIL
  FAIL --> FIELD{"Error identifies a field?"}
  FIELD -->|Yes, a matching control is present| CONTROL["Control sets aria-invalid and refers to FieldError ID"]
  FIELD -->|Yes, no matching control| UNMATCHED["Show FieldError. useFieldErrorFocus finds no associated control"]
  FIELD -->|No| ALERT["FieldError is a form-level alert"]
  CONTROL -->|Form wired to focus hook| FOCUS["useFieldErrorFocus finds and scrolls to associated target"]
  ALERT -->|Form wired to focus hook| FOCUS
  FORM -->|Allocation, Time off or Company closure edit| CLEAR["FormDialog invokes the form’s onEdit clear"]
  FORM -->|Resource or External field edit| KEEP["Field setters retain current error state"]
```

Allocation preflight uses the `startDate` key, while both date layouts check `dates`. A fixed-assignee create has no Assignee picker to receive a `resource` error. The focus hook can target the alert when the field key is null. The Add client browser test checks the field-to-alert association.

**Code references:** [Time off focus and clear](../../../apps/frontend/src/components/time-off/TimeOffForm.tsx#L170) · [Company closure focus and clear](../../../apps/frontend/src/components/time-off/ClosureForm.tsx#L95) · [ResourceForm.tsx:197](../../../apps/frontend/src/components/resources/ResourceForm.tsx#L197) · [ExternalForm.tsx:63](../../../apps/frontend/src/components/external/ExternalForm.tsx#L63) · [useEditSubmit.ts:64](../../../apps/frontend/src/hooks/useEditSubmit.ts#L64) · [Start and resource failures](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L141) · [Assignee fields](../../../apps/frontend/src/components/scheduler/AllocationTargetFields.tsx#L67) · [Date error key](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx#L73) · [allocationSubmit.ts:222](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L222) · [useAllocationDialogState.ts:125](../../../apps/frontend/src/components/scheduler/useAllocationDialogState.ts#L125) · [AllocationScheduleFields.tsx:272](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx#L272) · [textFields.tsx:60](../../../apps/frontend/src/components/common/fields/textFields.tsx#L60) · [useFieldError.ts:18](../../../apps/frontend/src/hooks/useFieldError.ts#L18) · [useFieldError.ts:34](../../../apps/frontend/src/hooks/useFieldError.ts#L34) · [dialog-layout.db.spec.ts:124](../../../e2e/dialog-layout.db.spec.ts#L124)
