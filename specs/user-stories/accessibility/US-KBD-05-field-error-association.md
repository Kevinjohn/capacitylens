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
