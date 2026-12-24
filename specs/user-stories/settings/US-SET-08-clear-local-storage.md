# US-SET-08 — Keep device preferences separate

As a company member, I want to keep display preferences on my device so that they do not change company data or appear in exports.

**Status:** Current
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Settings → My display
**Documentation:** [Settings](../../docs/using/settings.md#my-display)
**Source:** [SettingsView.tsx](../../../apps/frontend/src/components/settings/SettingsView.tsx)

## Acceptance criteria

- Device display preferences stay outside company exports. Scheduling records are never browser-persisted as a failed-read fallback; Settings has no clear-storage action. If browser storage is unavailable, a display choice still applies for the session but is not remembered.

## User flow

```mermaid
flowchart TD
A["Open Settings: My display"] --> B["Adjust this browser's display choices"]
B --> C["Views use the choices on this device"]
C --> D["Company data and exports are unaffected"]
```
