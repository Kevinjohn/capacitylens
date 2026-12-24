# US-SET-01 — Read company details and rename the company

As a company member, I want to see the company name, week start and time zone so that I can understand the shared calendar context, and to rename the company when I have edit access.

**Status:** Current
**Access:** Editors and higher can rename; Viewers read company details.
**Entry:** Settings → Data and support → Company details
**Documentation:** [Settings](../../docs/using/settings.md#calendar)
**Source:** [SettingsCompanySections.tsx](../../../apps/frontend/src/components/settings/SettingsCompanySections.tsx)
**Coverage:** [Two sessions renaming the company](../../../e2e/settings-calendar.db.spec.ts)

Editors and higher can rename the company. The company name follows the same validation and canonicalization rules as first-company setup. Viewers see the name read-only. Week start and time zone remain read-only after setup.

## Acceptance criteria

| Field          | Control                                                                         | Required/default/conditions                                                                          |
| -------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Company name   | Text field and **Save name** for Editors and higher; read-only text for Viewers | Initially the current company name; required when renamed, using the first-company setup name rules. |
| Week starts on | Read-only text                                                                  | Monday or Sunday; fixed for ordinary edits.                                                          |
| Time zone      | Read-only text                                                                  | Company time zone; fixed for ordinary edits.                                                         |

- The question-mark help control explains the company details.
- The name is normalized to NFC, whitespace is collapsed and trimmed, and the result must be a non-empty valid name of at most 100 Unicode characters. Invalid drafts are not truncated or silently repaired.
- Invalid changed drafts show an associated accessible error and do not offer Save. A draft that differs only in whitespace and canonicalizes to the current name has no Save action.
- While saving, the name field is read-only and **Save name** becomes disabled **Saving…**.
- Saving sends the canonical name through the ordinary company settings mutation. A failed request leaves the draft available for correction or retry and surfaces an error notice; a successful save displays the returned company name.
- An accepted rename replaces the draft with the current company name.
- If someone else changes any company setting after typing begins, **Save name** is refused and the first change stays stored. A notice says “Someone else changed the company settings, so your change wasn’t saved. Check the current settings, then try again.” The typed name stays in the field, and **Save name** works again without a reload.
- If the name itself changed elsewhere, **Current name: …** appears beside the field while the draft remains.
- Your own changes to other settings while typing do not refuse the rename.

## User flow

```mermaid
flowchart TD
A["Open Settings: Company details"] --> B["Read the company name, week start and time zone"]
B --> C{"Editor or higher?"}
C -->|Yes| D["Edit the company name"]
D --> E{"Is the changed name valid after normalization?"}
E -->|No| F["Show an accessible error; keep Save unavailable"]
E -->|Yes| G["Save the canonical name"]
G -->|Saved| H["See the new name"]
G -->|Request fails| I["Keep the draft and show an error notice"]
G -->|Someone else changed the settings| L["Keep the draft, say so and show the current name if it changed"]
L --> G
C -->|No| J["See the company name read-only"]
B --> K["Open the help explanation if needed"]
```

## Code flow

The company name uses the [shared planning write](../REFERENCE.md#planning-reads-and-writes). The diagram follows the field through that shared boundary to its receipt. Ordinary settings updates freeze the established calendar fields. [US-DAT-02](../data/US-DAT-02-import-json.md#code-flow) traces the separate full-import path that can replace them.

```mermaid
flowchart TD
  settingsView["SettingsView checks that an active company exists"] --> bottom["SettingsBottomSections passes company name and resolved calendar settings"]
  bottom --> details["SettingsCompanyOptions renders the name field for Editors and higher, otherwise read-only text; formats week start and time-zone label"]
  details --> input["SettingsCompanyOptions normalizes and validates the draft; invalid values get an associated alert"]
  input -->|Valid change| save["Save name calls updateSetting with the canonical name"]
  save --> update["useSettingsViewModel calls updateCompany with the company timestamp from when typing began; planningActions sends settings.update"]
  update -->|Accepted| receipt["Planning receipt updates company state; the changed name replaces the draft"]
  update -->|Rejected| notice["useSettingsViewModel shows an error notice; local draft remains"]
  update -->|E_STALE_REVISION| stale["Planning refreshes; the notice names the conflict and the draft takes the current timestamp for the next try"]
  details --> read["Render Week starts on and Time zone as read-only rows"]
```

**Code references:** [SettingsView.tsx:45](../../../apps/frontend/src/components/settings/SettingsView.tsx#L45) · [SettingsView.tsx:87](../../../apps/frontend/src/components/settings/SettingsView.tsx#L87) · [SettingsCompanySections.tsx:33](../../../apps/frontend/src/components/settings/SettingsCompanySections.tsx#L33) · [useSettingsViewModel.ts:100](../../../apps/frontend/src/components/settings/useSettingsViewModel.ts#L100) · [planningActions.ts:545](../../../apps/frontend/src/store/planningActions.ts#L555) · [strings.ts:72](../../../packages/shared/src/lib/strings.ts#L72) · [settings_intent_service.ts:32](../../../apps/backend/app/services/planning/handlers/settings_intent_service.ts#L32) · [DECISIONS.md](../../decisions.md#data-and-company-separation) · [company_import_service.ts:155](../../../apps/backend/app/services/company_import_service.ts#L155)
