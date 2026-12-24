# US-SET-04 — Open a feedback email

As an Owner or Admin, I want to open a preaddressed feedback email so that I can report a problem with its build context.

**Status:** Current
**Access:** Owner, Admin
**Entry:** Diagnostics → Send feedback (when configured)
**Documentation:** [Diagnostics](../../docs/admin/diagnostics.md)
**Source:** [DiagnosticsBuildDetails.tsx](../../../apps/frontend/src/components/diagnostics/DiagnosticsBuildDetails.tsx)

## Acceptance criteria

- With a configured valid feedback address, **Send feedback** opens a mail draft to that address with the subject `CapacityLens feedback`, followed by the build stamp when one is configured. Without a valid address the link is absent.

These values come from the browser build configuration. They remain available on the Diagnostics page when an Admin View as member projection can open it but the live server report is unavailable. See [Copy diagnostics](US-SET-16-diagnostics.md).

## User flow

```mermaid
flowchart TD
A["Open Diagnostics"] --> B{"Feedback address configured?"}
B -->|yes| C["Select Send feedback"] --> D["Review the draft in the email application"]
B -->|no| E["No feedback action is shown"]
```
