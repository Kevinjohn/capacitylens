# US-SET-01 — Company details

As a company member, I want to see the company name, week start and time zone so that I can understand the shared calendar context, and to rename the company when I have edit access.

**Status:** Current.
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Settings → Data and support → Company details
**Documentation:** [Settings](../../docs-src/using/settings.md#calendar)
**Source:** [SettingsCompanySections.tsx](../../apps/frontend/src/components/settings/SettingsCompanySections.tsx)

Editors and higher can rename the company. The company name follows the same validation and canonicalization rules as first-company setup. Viewers see the name read-only. Week start and time zone remain read-only after setup.

## Acceptance criteria

| Field          | Control                                                                         | Required/default/conditions                                                        |
| -------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Company name   | Text field and **Save name** for Editors and higher; read-only text for Viewers | Selected at company setup; may be renamed with the first-company setup name rules. |
| Week starts on | Read-only text                                                                  | Monday or Sunday; fixed for ordinary edits.                                        |
| Time zone      | Read-only text                                                                  | Company time zone; fixed for ordinary edits.                                       |

- The question-mark help control explains the company details.
- A saved rename is a normal company settings change and can be undone.

## User flow

```mermaid
flowchart TD
A["Open Settings: Company details"] --> B["Read the company name, week start and time zone"]
B --> C{"Editor or higher?"}
C -->|Yes| D["Edit and save the company name"]
C -->|No| E["See the company name read-only"]
B --> F["Open the help explanation if needed"]
```

## Code flow

The company name uses the existing company settings update and undo path. Ordinary settings updates freeze the established calendar fields. [US-DAT-02](../data/US-DAT-02-import-json.md#code-flow) traces the separate full-import path that can replace them.

```mermaid
flowchart TD
  settingsView["SettingsView checks that an active company exists"] --> bottom["SettingsBottomSections passes company name and resolved calendar settings"]
  bottom --> details["SettingsCompanyOptions renders the name field for Editors and higher, otherwise read-only text; formats week start and time-zone label"]
  details --> display["Save the name through updateSetting and the existing settings mutation"]
  details --> read["Render Week starts on and Time zone as read-only rows"]
```

**Code references:** [SettingsView.tsx:45](../../apps/frontend/src/components/settings/SettingsView.tsx#L45) · [SettingsView.tsx:61](../../apps/frontend/src/components/settings/SettingsView.tsx#L61) · [SettingsCompanySections.tsx:12](../../apps/frontend/src/components/settings/SettingsCompanySections.tsx#L12) · [selectors.ts:88](../../apps/frontend/src/store/selectors.ts#L88) · [DECISIONS.md](../../DECISIONS.md#data-and-company-separation) · [company_import_service.ts:163](../../apps/backend/app/services/company_import_service.ts#L163)
