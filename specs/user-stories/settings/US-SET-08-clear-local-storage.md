# US-SET-08 — Keep device preferences separate

As a company member, I want to keep display preferences on my device so that they do not change company data or appear in exports.

**Status:** Current
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Settings → My display
**Documentation:** [Settings](../../docs/using/settings.md#my-display)
**Source:** [SettingsView.tsx](../../../apps/frontend/src/components/settings/SettingsView.tsx)

## Acceptance criteria

- Device display preferences stay outside company exports. Scheduling records are never browser-persisted as a failed-read fallback; Settings has no clear-storage action.

## User flow

```mermaid
flowchart TD
A["Open Settings: My display"] --> B["Adjust this browser's display choices"]
B --> C["Views use the choices on this device"]
C --> D["Company data and exports are unaffected"]
```

## Code flow

The company settings mutation follows the [shared write path](../REFERENCE.md#company-setting-writes), outside these device preferences.

```mermaid
flowchart TD
  view["SettingsView renders My display using useDisplayPreferences"] --> source{"Which device preference changed?"}
  source -->|Appearance| theme["setTheme calls writeStoredTheme and applyThemeToDom, then updates store"]
  source -->|Bar labels or utilisation| maps["setBarLabelPref or setUtilisationPref writes the corresponding map, then publishes it"]
  source -->|Minimise weekends| weekends["setMinimiseWeekends attempts persistence before publishing the display flag"]
  theme --> storage["Storage errors only lose persistence; in-memory changes still apply"]
  maps --> storage
  weekends --> storage
```

**Code references:** [SettingsView.tsx:89](../../../apps/frontend/src/components/settings/SettingsView.tsx#L89) · [runtimeSlice.ts:151](../../../apps/frontend/src/store/slices/runtimeSlice.ts#L151) · [displayPrefs.ts:37](../../../apps/frontend/src/lib/displayPrefs.ts#L37) · [theme.ts:25](../../../apps/frontend/src/lib/theme.ts#L25) · [DECISIONS.md](../../decisions.md#data-and-company-separation)
