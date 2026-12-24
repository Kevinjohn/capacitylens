# US-NAV-06 — Choose appearance

As a company member, I want to choose this device’s light or dark appearance so that the interface suits my viewing conditions.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Settings → My display → Appearance on this device

**Documentation:** [Settings](../../docs/using/settings.md)

**Source:** [SettingsAppearanceSection.tsx](../../../apps/frontend/src/components/settings/SettingsAppearanceSection.tsx); [theme.ts](../../../apps/frontend/src/lib/theme.ts)

## Acceptance criteria

- Settings → My display → **Appearance on this device** offers **Light**, **Dark** and **Match system**. The sidebar has no theme action. The choice applies across companies on this device. With no stored choice, appearance starts in **Light**. **Match system** follows live operating-system appearance changes. If browser storage is unavailable, appearance still updates for the current session.

## User flow

```mermaid
flowchart TD
  DEFAULT["First visit starts in Light"] --> human1["Choose Light, Dark, or Match system in Settings"]
  human2["Appearance updates and the browser tries to remember it on this device"]
  human1 --> human2
  human2 -->|Match system selected| OS["Appearance tracks later OS scheme changes"]
  human2 -->|Storage unavailable| TEMP["Current session still uses the chosen appearance"]
```
