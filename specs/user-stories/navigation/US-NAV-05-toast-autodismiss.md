# US-NAV-05 — Read and dismiss action notices

As a company member, I want action feedback announced without blocking the page so that I can understand the result and continue.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Application live notice; Close toast button when present

**Documentation:** [Help](../../docs/using/help.md)

**Source:** [useAppShellViewModel.ts](../../../apps/frontend/src/components/useAppShellViewModel.ts); [AppShell.tsx](../../../apps/frontend/src/components/AppShell.tsx)

## Acceptance criteria

- Notices appear at the bottom centre. Informational notices and warnings use polite announcements; errors use assertive announcements. Informational notices close after 4 seconds; warnings and errors have no timer. **Close toast** can dismiss any notice. A replacement notice or leaving the shell also removes the toast from display.

## User flow

```mermaid
flowchart TD
  human1["An action produces a notice"]
  human2["Notice appears in the page live region"]
  human3["Info notice closes after its display period"]
  human4["Warning or error notice stays until closed, replaced or the shell unmounts"]
  human1 --> human2
  human2 -->|Information| human3
  human2 -->|Warning or error| human4
  human2 -->|Close toast| CLOSE["Dismiss notice early"]
```
