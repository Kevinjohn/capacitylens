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

## Code flow

```mermaid
flowchart TD
  visibility["Shared route access exposes Diagnostics in Help and buildPageItems palette"] --> route["DiagnosticsRoute checks useDiagnosticsAccessDecision"]
  route -->|Pending| loading["Show loading"]
  route -->|Denied| redirect["Replace route with the root"]
  route -->|Allowed| page["DiagnosticsView calls useDiagnosticsViewModel"]
  page --> initial["Show a checking state and a disabled copy action"]
  page --> request["Run one diagnostics query scoped to signed-in identity, company and View as member generation"]
  request --> gate["Diagnostics routes require account admission and sensitive() blocks view-as reads"]
  gate -->|Allowed| authorize["DiagnosticsController checks live Owner or Admin via withActor(signIn)"]
  gate -->|Refused| fallback
  authorize -->|Allowed| response["Read permitted server facts"]
  authorize -->|Refused| fallback["Report server observations unavailable"]
  request -->|Unreachable| fallback
  response -->|Read succeeds| format["readDiagnostics and formatDiagnostics build the allowlisted report"]
  response -->|Database or migration-record check fails| partial["Use flat 503 server report with reachable server and unavailable database"]
  partial --> format
  fallback --> format
  format --> copy["Enable Copy diagnostics; copy the displayed report with navigator.clipboard.writeText"]
  copy -->|Success| copied["Show copied status"]
  copy -->|Unavailable or failed| retry["Show copy failure and retain the control"]
```

**Code references:** [HelpView.tsx](../../../apps/frontend/src/components/HelpView.tsx#L56) · [navLinks.ts](../../../apps/frontend/src/lib/navLinks.ts#L158) · [buildPaletteItems.ts](../../../apps/frontend/src/components/buildPaletteItems.ts#L97) · [router.tsx](../../../apps/frontend/src/router.tsx#L130) · [DiagnosticsView.tsx](../../../apps/frontend/src/components/diagnostics/DiagnosticsView.tsx#L8) · [useDiagnosticsViewModel.ts](../../../apps/frontend/src/components/diagnostics/useDiagnosticsViewModel.ts#L12) · [diagnostics.ts](../../../apps/backend/start/routes/diagnostics.ts#L11) · [diagnostics_controller.ts](../../../apps/backend/app/controllers/diagnostics_controller.ts#L11) · [serverDiagnostics.ts](../../../apps/frontend/src/data/serverDiagnostics.ts#L16) · [buildInfo.ts](../../../apps/frontend/src/data/buildInfo.ts#L160)
