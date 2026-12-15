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

## Code flow

```mermaid
flowchart TD
  notice["setNotice publishes the current notice"] --> bridge["useNoticeBridge captures its identity"]
  bridge --> tone{"showNoticeToast chooses tone"}
  tone -->|info| timed["Base UI toast has a 4000 ms timeout"]
  tone -->|warning or error| manual["Base UI toast has timeout 0 and stays until closed"]
  timed --> done["Dismiss or auto-close calls clear"]
  manual --> done
  done --> guard["clear calls setNotice(null) only if the same notice is current"]
  bridge -->|replacement or unmount| cleanup["Effect cleanup dismisses the previous toast ID from display"]
```

**Code references:** [setNotice](../../../apps/frontend/src/store/slices/runtimeSlice.ts#L141) · [shellNotices.ts:8](../../../apps/frontend/src/components/app-shell/shellNotices.ts#L8) · [shellNotices.ts:19](../../../apps/frontend/src/components/app-shell/shellNotices.ts#L19) · [AppShell.tsx:49](../../../apps/frontend/src/components/AppShell.tsx#L49)
