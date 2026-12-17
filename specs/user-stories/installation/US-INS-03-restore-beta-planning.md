# US-INS-03 — Restore beta planning into a fresh installation

As an Owner moving to a fresh installation, I want to restore the source company's planning data so that the agency can continue without upgrading an earlier beta database.

**Status:** Operator
**Access:** Source Owner for full export; hosting operator installs the destination; destination Owner previews and applies the import.
**Entry:** Source Settings → Data and support → Import and export → Export JSON; fresh destination setup → Import JSON
**Documentation:** [Restore planning from a beta JSON export](../../docs/self-hosting/install-without-docker.md#restore-planning-from-a-beta-json-export); [Upgrade policy](../../docs/self-hosting/upgrades.md#restore-beta-planning-into-a-fresh-installation)
**Source:** [CompanyExportController](../../../apps/backend/app/controllers/company_export_controller.ts); [CompanyImportService](../../../apps/backend/app/services/company_import_service.ts); [prepareCompanyImport](../../../packages/shared/src/data/companyExport.ts)

## Acceptance criteria

- Export the source as its Owner and keep the downloaded full `capacitylens-beta` schema version 2 document unchanged. Do not copy the source database or run `app:upgrade` on an earlier beta or alpha database.
- Install the new release with `CAPACITYLENS_DB` pointing to a fresh database. Bootstrap the new identity and create its company before importing. The destination Owner chooses **Import JSON**, reviews the preview, selects **Replace data**, and confirms with that Owner's current password for this import action.
- The destination keeps its company ID, identity, password, memberships, admission records, sessions and existing member-to-resource links. Source identities, passwords, memberships, admission records and sessions are not exported or imported. Planning IDs and relationships stay stable; portable company settings and planning rows replace the destination company data.
- Preview and apply refuse a malformed, redacted, foreign or otherwise invalid document. A referenced source resource must exist in the source document; every existing destination member link must resolve to an imported person. A missing source reference or a destination link to a missing/non-person row blocks replacement and leaves current data intact.
- After replacement, verify the imported people, catalogue, schedule and company settings; make an allocation edit and reload. [Invite members again](../team/US-TEAM-02-invite-member.md) and [link them to imported people](../team/US-TEAM-07-link-resource.md) as needed. Keep the source installation and export until verification is complete.
- Import is atomic and not undoable. Before dispatch, an unsettled planning context blocks apply. If the client receives no response, HTTP 408 or 5xx after dispatch, it refreshes destination data but still reports an unconfirmed outcome; a successful refresh does not prove that the import applied. A failed refresh keeps writes suspended until reload. An unchanged acknowledgement skips the refresh; a confirmed changed import whose fresh read fails also keeps writes suspended.

## User flow

```mermaid
flowchart TD
  source["Source Owner exports full JSON and keeps the file unchanged"] --> install["Operator installs a fresh destination release and database"]
  install --> setup["Bootstrap destination Owner and create destination company"]
  setup --> choose["Destination Owner selects Import JSON and reviews the preview"]
  choose -->|Invalid document or destination links| refuse["Read refusal; destination data remains"]
  choose -->|Valid preview| confirm["Select Replace data and enter destination Owner's current password"]
  confirm -->|Cancel| preview["Close password dialog and return to preview"]
  confirm -->|Wrong password| passwordError["Stay in password dialog and show confirmation error"]
  passwordError --> confirm
  confirm -->|Planning unready before dispatch| blocked["Keep preview; resolve planning state before retrying"]
  confirm -->|Changed acknowledgement| fresh["Read fresh planning data"]
  fresh -->|Successful read| verify["Verify planning and settings; edit an allocation and reload"]
  fresh -->|Read failed| reload
  confirm -->|Unchanged acknowledgement| unchanged["Keep accepted planning state; import made no change"]
  verify --> reinvite["Invite members again and relink them to imported people"]
  confirm -->|No response, HTTP 408 or 5xx after dispatch| uncertain["Refresh destination data and show unconfirmed outcome; successful refresh does not prove apply"]
  uncertain -->|Refresh failed| reload["Keep writes suspended until reload"]
  uncertain -->|Refresh succeeded| inspect["Inspect current destination data before deciding whether to retry"]
```

## Code flow

```mermaid
flowchart TD
  export["Owner uses Export JSON → CompanyExportController.show"] --> full["Build version 2 full export with portable company rows only"]
  install["Operator creates fresh destination and bootstraps a new identity"] --> company["Destination Owner creates company with its own ID"]
  full --> preview["ImportPreviewsController.store validates request and parses document"]
  company --> preview
  preview --> owner["withActor and requirePasswordConfirmationActor check live destination Owner access"]
  owner -->|Refused| reject["Show preview refusal; do not replace"]
  owner -->|Allowed| prepare["CompanyImportService.previewCompanyImport reads destination links and calls prepareCompanyImport"]
  prepare -->|Invalid source references, non-person destination link or ID collision| reject
  prepare -->|Valid| password["Password confirmation binds destination company, preview revision and document digest"]
  password --> apply["ImportsController.store reparses document and applyConfirmedImport rechecks Owner, proof and revision in transaction"]
  apply -->|Refused or stale before change| rollback["Roll back and show refusal; stale requires a new preview"]
  apply -->|Unchanged| same["Consume confirmation without changing the revision or rows"]
  apply -->|Changed| replace["Rebind source company scope to destination ID and replace planning rows/settings; preserve destination identities, memberships, links and sessions"]
  replace --> audit["Commit audit and advance planning revision (clients refresh and clear local schedule history)"]
  audit -->|Reply delivered and changed| reconcile["Reconcile destination planning state"]
  apply -->|No response, HTTP 408 or 5xx after dispatch| uncertain["runSuspendedReplacement refreshes; report remains unconfirmed even if refresh succeeds"]
  same -->|isChanged=false| unchanged["Skip refresh; preserve accepted state"]
  uncertain -->|Read failed| suspended
  uncertain -->|Read accepted| inspect["Accept refreshed data and retain unconfirmed result"]
  reconcile -->|Fresh read accepted| check["Accept refreshed state after acknowledged change"]
  reconcile -->|Read failed| suspended["Keep writes suspended and require reload"]
```

See [Preview and replace company data](../data/US-DAT-02-import-json.md) for the application flow and [Confirm the exact import operation](../data/US-DAT-08-preview-exact-import.md) for password proof behavior.

**Code references:** [Beta fresh-install procedure](../../docs/self-hosting/upgrades.md#restore-beta-planning-into-a-fresh-installation) · [CompanyExportController](../../../apps/backend/app/controllers/company_export_controller.ts#L32) · [ImportPreviewsController](../../../apps/backend/app/controllers/import_previews_controller.ts#L25) · [CompanyImportService](../../../apps/backend/app/services/company_import_service.ts#L186) · [prepareCompanyImport](../../../apps/backend/app/services/export/company_export.ts#L164) · [ImportsController](../../../apps/backend/app/controllers/imports_controller.ts#L19) · [ImportExport](../../../apps/frontend/src/components/ImportExport.tsx#L95) · [useServerImport](../../../apps/frontend/src/components/import-export/useServerImport.ts#L82) · [runSuspendedReplacement](../../../apps/frontend/src/store/suspendedReplacement.ts#L54) · [Installation](US-INS-01-install-one-agency.md) · [Import journey](../data/US-DAT-02-import-json.md)
