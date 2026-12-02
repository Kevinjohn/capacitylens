# US-NAV-06 — Choose appearance

As a company member, I want to choose this device’s light or dark appearance so that the interface suits my viewing conditions.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Settings → My display → Appearance on this device

**Documentation:** [Settings](../../docs-src/using/settings.md)

**Source:** [SettingsAppearanceSection.tsx](../../apps/frontend/src/components/settings/SettingsAppearanceSection.tsx); [theme.ts](../../apps/frontend/src/lib/theme.ts)

## Acceptance criteria

- Settings → My display → **Appearance on this device** offers **Light**, **Dark** and **Match system**. The sidebar has no theme action. The choice applies across companies on this device. With no stored choice, appearance starts in **Light**. **Match system** follows live operating-system appearance changes. If browser storage is unavailable, appearance still updates for the current session.
- With the operating system’s reduced-motion setting, CSS animations and transitions are shortened to a near-zero duration.

## User flow

```mermaid
flowchart TD
  DEFAULT["First visit starts in Light"] --> human1["Choose Light, Dark, or Match system in Settings"]
  human2["Appearance updates and the browser tries to remember it on this device"]
  human1 --> human2
  human2 -->|Match system selected| OS["Appearance tracks later OS scheme changes"]
  human2 -->|Storage unavailable| TEMP["Current session still uses the chosen appearance"]
```

## Code flow

The CSS uses the resolved scheme. Reduced-motion CSS responds independently to the OS motion preference.

```mermaid
flowchart TD
  read["readRuntimeInitialState loads readStoredTheme with light fallback"] --> boot["main applies theme at boot and installs watchSystemTheme"]
  control["SettingsAppearanceSection passes the selected theme to setTheme"] --> save["writeStoredTheme attempts localStorage and preserves the in-memory choice"]
  save --> paint["applyThemeToDom uses resolveTheme and sets html data-theme"]
  save --> state["Runtime store retains the selected preference"]
  boot --> paint
  boot -->|OS scheme changes| watch{"watchSystemTheme sees system selected?"}
  watch -->|yes| paint
  watch -->|no| keep["Keep the explicit scheme"]
```

**Code references:** [index.css:562](../../apps/frontend/src/index.css#L562) · [SettingsAppearanceSection.tsx:55](../../apps/frontend/src/components/settings/SettingsAppearanceSection.tsx#L55) · [readRuntimeInitialState](../../apps/frontend/src/store/slices/runtimeSlice.ts#L73) · [setTheme](../../apps/frontend/src/store/slices/runtimeSlice.ts#L151) · [main.tsx:21](../../apps/frontend/src/main.tsx#L21) · [theme.ts:25](../../apps/frontend/src/lib/theme.ts#L25) · [theme.ts:49](../../apps/frontend/src/lib/theme.ts#L49)
