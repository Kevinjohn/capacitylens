# US-SET-03 — Read build details

As an Owner or Admin, I want to read the build details so that I can identify which version I am using.

**Status:** Current
**Access:** Owner, Admin
**Entry:** Help → Diagnostics (Owner, Admin) or the command palette → Diagnostics, then Build details (when configured)
**Documentation:** [Diagnostics](../../docs/admin/diagnostics.md)
**Source:** [DiagnosticsBuildDetails.tsx](../../../apps/frontend/src/components/diagnostics/DiagnosticsBuildDetails.tsx)

## Acceptance criteria

- With a configured build SHA, Build details shows `build {SHA} · server` as plain text. Without a SHA the stamp is absent, and Build details is omitted when there is also no feedback address.

These values come from the browser build configuration. They remain available on the Diagnostics page when an Admin View as member projection can open it but the live server report is unavailable. See [Copy diagnostics](US-SET-16-diagnostics.md).

## User flow

```mermaid
flowchart TD
A["Open Diagnostics from Help or the command palette"] --> B{"What is configured?"}
B -->|Build identifier| C["Read the build identifier and mode"]
B -->|Feedback only| link["Build details shows the feedback link"]
B -->|Neither| D["Build details is omitted"]
```
