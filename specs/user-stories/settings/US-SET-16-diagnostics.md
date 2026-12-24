# US-SET-16 — Copy diagnostics

As an Owner or Admin, I want to copy diagnostics so that I can share useful troubleshooting details.

**Status:** Current
**Access:** Owner, Admin
**Entry:** Help → Diagnostics (Owner, Admin) or the command palette → Diagnostics, then Copy diagnostics
**Documentation:** [Diagnostics](../../docs/admin/diagnostics.md)
**Source:** [DiagnosticsView.tsx](../../../apps/frontend/src/components/diagnostics/DiagnosticsView.tsx)

## Acceptance criteria

- Diagnostics is not in the left menu. Owners and Admins open it from the **Diagnostics** link on Help or from the command palette; Editors and Viewers see neither, and `/diagnostics` redirects them to the schedule.
- An Admin **View as member** projection can open Diagnostics. The sensitive server read is refused, so the report shows server observations as unavailable.
- If the database or migration check fails, the report shows the server as reachable and the database as unavailable.
- While the server observation is pending, **Copy diagnostics** is disabled and indicates that the check is in progress. After a successful observation or a real read failure, copying is enabled and copies exactly the displayed report. It shows confirmation or a clipboard error. Reopening Diagnostics starts a fresh observation.

## User flow

```mermaid
flowchart TD
A["Open Help and select Diagnostics, or choose Diagnostics in the command palette"] --> A2["Diagnostics opens"]
A2 --> pending["Wait while the server observation is pending; copying is disabled"]
pending -->|Settled| B["Copy the displayed report"]
A2 -->|Viewing as an Admin| unavailable["Server observations stay unavailable"]
unavailable --> B
B --> C{"Clipboard copy succeeds?"}
C -->|yes| D["Paste the support report where needed"]
C -->|no| E["Read the clipboard error and retry when available"]
```
