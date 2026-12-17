# US-DAT-02 — Preview and replace company data

As an Owner, I want to preview and replace company data so that I can restore a valid full export into this company.

**Status:** Current
**Access:** Owner with company import permission, outside View as member.
**Entry:** Settings → Data and support → Import and export → Import JSON
**Documentation:** [Settings](../../docs/using/settings.md#import-and-export)
**Source:** [ImportExport.tsx](../../../apps/frontend/src/components/ImportExport.tsx), [ImportPreview.tsx](../../../apps/frontend/src/components/import-export/ImportPreview.tsx), [PasswordConfirmationDialog.tsx](../../../apps/frontend/src/auth/PasswordConfirmationDialog.tsx)

## Acceptance criteria

| Field       | Control                                | Required/default/conditions                                                                                                        |
| ----------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Import JSON | JSON file chooser                      | Initially no file. Chooser filters for application/json. Requires a readable, full CapacityLens beta export with schema version 2. |
| Password    | Password input in **Confirm it’s you** | Initially blank. Required current Owner password.                                                                                  |

- Expand **Import and export** to select a file. An unreadable file or invalid JSON shows an error notice. A readable JSON file opens **Import data?**. If the server refuses the preview, the dialog displays its error and offers no **Replace data**.
- Import preview and apply JSON request bodies use a 20 MB parser limit. This is the compact request body after the browser reads the selected file, not a direct limit on the original file's byte size.
- An accepted preview shows, in the same **Import data?** dialog, the planning record count, the company named in the file, the filename with the replacement counts and **This cannot be undone.**, and that no data has changed yet. **Replace data** opens **Confirm it’s you**. A password refusal stays there. **Cancel** returns to the preview dialog, whose **Cancel** or close discards the selection. Switching companies discards the selection. Selecting another file starts a new preview.
- Import validates each row against the exported company before binding its scope to the destination. The destination keeps its company ID, identities, memberships, admission records and sessions. Import preserves planning IDs and portable settings, including company name, time zone and week start. Preview and apply refuse if any existing destination member-to-resource link does not point to an imported person row; accepted imports leave those links unchanged.
- To restore a source installation into a fresh one, export the unchanged full beta version 2 document as the source Owner, complete fresh Owner and company setup on the destination, then preview and apply the file using the new destination Owner's password. The new installation keeps its own sign-in identity and company ID; source identities, passwords, memberships and sessions do not transfer. After replacement, verify the imported planning data, then invite and link members again as needed. Follow the [fresh-install restore steps](../../docs/self-hosting/install-without-docker.md#restore-planning-from-a-beta-json-export).
- While replacement and reconciliation are in progress, the progress dialog stays open and another import cannot start. A stale apply requires a new preview. A confirmed changed import rereads planning, while an unchanged import retains the existing revision and history. A timeout, server failure or lost reply may have committed, so the app rereads and asks the Owner to check. If rereading fails, writes stay suspended and the dialog offers **Reload**. If Settings closes before an outstanding reload can be selected, the page reloads automatically.

## User flow

```mermaid
flowchart TD
  choose["Import JSON → Choose a file"] -->|Unreadable or invalid JSON| notice["Read error notice"]
  choose -->|Parsed| preview["Review the file's company and planning record count"]
  preview -->|Refused| denied["Read preview error; Replace data unavailable"]
  preview -->|Cancel or close| cancel["Discard selection"]
  preview -->|Replace data| proof["Confirm it’s you → Password → Continue"]
  proof -->|Cancel| preview
  proof -->|Password refused| proof
  proof -->|Confirmed| pending["Wait for import and any follow-up read"]
  pending -->|Stale| repeat["Start a new preview"]
  pending -->|Other refusal or unavailable to start| notice
  pending -->|Unchanged| same["Continue with existing data and history"]
  pending -->|Changed and refreshed| changed["See imported company data"]
  pending -->|Uncertain and refreshed| unknown["Check the displayed data"]
  pending -->|Read failed| reload["Select Reload before making changes"]
```

## Code flow

```mermaid
flowchart TD
  entry["ImportExport offers file selection with company:import"] --> parse["useImportFlow reads the selected JSON and tracks preview and confirmation"]
  parse -->|Read or parse failure| notice["Show an error notice"]
  parse -->|Parsed| preview["ImportPreviewsController.store parses the v2 document, checks live Owner access, then validates full document and destination with previewCompanyImport"]
  preview -->|Refused| refusedPreview["ImportPreview shows the reason with no Replace data"]
  preview -->|Accepted| replaceButton["ImportPreview shows counts and the replacement; the dialog offers Replace data"]
  replaceButton -->|Cancel or close| clear["Clear selection"]
  refusedPreview -->|Close| clear
  replaceButton -->|Replace data| proof["PasswordConfirmationDialog requests proof for the document and preview revision"]
  proof -->|Cancel| replaceButton
  proof -->|Refused| proofError["Keep the password dialog open with the error"]
  proof -->|confirmationId| suspend["useServerImport uses runSuspendedReplacement"]
  suspend -->|Planning not ready| notice
  suspend -->|Ready| dispatch["companyDataRequests.applyImport sends the document, preview revision and confirmation ID"]
  dispatch --> apply["ImportsController.store calls applyConfirmedImport to recheck Owner, spend matching proof and apply in one transaction"]
  apply -->|Unchanged| resume["Resume writes with current revision and history"]
  apply -->|Changed| replace["Replace scoped rows and portable settings under the destination ID; commit audit and new revision"]
  apply -->|Refused or stale| retry["Roll back if dispatched; resume writes and show refusal; stale needs a new preview"]
  replace --> refresh["runSuspendedReplacement rereads canonical planning data"]
  dispatch -->|Reply lost, 408 or 5xx| unknown["Record uncertain result"]
  unknown --> refresh
  refresh -->|Accepted committed result| report["Resume writes and report result"]
  refresh -->|Accepted after uncertainty| check["Resume writes and ask Owner to check displayed data"]
  refresh -->|Failed in current planning context| reload["Keep writes suspended and require reload"]
  reload -->|Import tools unmount or are already gone| restart["Reload the page"]
```

The current replacement writes the portable company settings, including the name, time zone and week start. The [ordinary company edit guard](../../../apps/backend/app/services/planning/entity_rules.ts#L231) is a separate path. See [Confirm the exact import operation](US-DAT-08-preview-exact-import.md#code-flow) for how the proof binds the reviewed document and revision.

**Code references:** [ImportExport.tsx](../../../apps/frontend/src/components/ImportExport.tsx#L95) · [useServerImport.ts](../../../apps/frontend/src/components/import-export/useServerImport.ts#L46) · [suspendedReplacement.ts](../../../apps/frontend/src/store/suspendedReplacement.ts#L54) · [import_previews_controller.ts](../../../apps/backend/app/controllers/import_previews_controller.ts#L25) · [imports_controller.ts](../../../apps/backend/app/controllers/imports_controller.ts#L19) · [company_import_service.ts](../../../apps/backend/app/services/company_import_service.ts) · [Portable company fields](../../../apps/backend/app/services/export/company_export_fields.ts) · [Scope rebinding](../../../apps/backend/app/services/export/company_export.ts) · [import_apply.spec.ts](../../../apps/backend/tests/functional/import_apply.spec.ts#L155)
