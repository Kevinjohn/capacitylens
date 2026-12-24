# US-SET-02 — Choose allocation bar labels

As a company member, I want to choose allocation bar labels so that schedule bars show the context I need.

**Status:** Current
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Settings → My display → Allocation labels on this device
**Documentation:** [Settings](../../docs/using/settings.md#my-display)
**Source:** [SettingsAppearanceSection.tsx](../../../apps/frontend/src/components/settings/SettingsAppearanceSection.tsx)

## Acceptance criteria

| Field             | Control | Required/default/conditions      |
| ----------------- | ------- | -------------------------------- |
| Show client name  | Switch  | On by default; this device only. |
| Show project name | Switch  | On by default; this device only. |

The switches do not change the accessible name a Viewer hears, which always includes the project and client.

## User flow

```mermaid
flowchart TD
A["Open Settings: Allocation labels on this device"] --> B["Choose whether to show client and project names"]
B --> C["Schedule bars use those labels in this browser"]
```
