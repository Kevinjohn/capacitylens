# US-SET-01 — Read company details and rename the company

As a company member, I want to see the company name, week start and time zone so that I can understand the shared calendar context, and to rename the company when I have edit access.

**Status:** Current
**Access:** Editors and higher can rename; Viewers read company details.
**Entry:** Settings → Data and support → Company details
**Documentation:** [Settings](../../docs/using/settings.md#company-details)
**Source:** [SettingsCompanySections.tsx](../../../apps/frontend/src/components/settings/SettingsCompanySections.tsx)

Editors and higher can rename the company; Viewers see the name read-only. The company name follows the same validation and canonicalization rules as first-company setup. The Owner can change the company's language after confirming their password; Admins, Editors and Viewers see it read-only. Week start and time zone remain read-only after setup.

## Acceptance criteria

| Field          | Control                                                                         | Required/default/conditions                                                                          |
| -------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Company name   | Text field and **Save name** for Editors and higher; read-only text for Viewers | Initially the current company name; required when renamed, using the first-company setup name rules. |
| Language       | Select for the Owner; read-only text for other roles                            | Shipped languages only; prompts for password confirmation before updating the company language.      |
| Week starts on | Read-only text                                                                  | Monday or Sunday; fixed for ordinary edits.                                                          |
| Time zone      | Read-only text                                                                  | Company time zone; fixed for ordinary edits.                                                         |

- The question-mark help control explains the company details.
- The name is normalized to NFC, whitespace is collapsed and trimmed, and the result must be a non-empty valid name of at most 100 Unicode characters. Invalid drafts are not truncated or silently repaired.
- Invalid changed drafts show an associated accessible error and do not offer Save. A draft that differs only in whitespace and canonicalizes to the current name has no Save action.
- While saving, the name field is read-only and **Save name** becomes disabled **Saving…**.
- Saving sends the canonical name through the ordinary company settings mutation. A failed request leaves the draft available for correction or retry and surfaces an error notice; a successful save displays the returned company name.
- An accepted rename replaces the draft with the current company name.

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
C -->|No| J["See the company name read-only"]
B --> K["Open the help explanation if needed"]
```
