# US-DAT-08 — Confirm the exact import operation

As an Owner, I want to confirm the exact import operation so that my password cannot authorise a different replacement.

**Status:** Current
**Access:** Owner with live import authority, outside View as member.
**Entry:** Import preview → Replace data → password confirmation
**Documentation:** [Settings](../../docs/using/settings.md#import-and-export)
**Source:** [ImportExport.tsx](../../../apps/frontend/src/components/ImportExport.tsx)

## Acceptance criteria

- Enter the current **Password** and use **Continue** in [Preview and replace company data](US-DAT-02-import-json.md). The confirmation request carries no import document; it binds the previewed company revision and the canonical parsed document's lowercase SHA-256 digest (64 hexadecimal characters). It expires after five minutes and is for this one action.

- **Cancel** returns to the replacement warning. A password refusal leaves its form open. If planning has unsettled changes, the browser stops before sending the apply. A stale apply is refused, rolls back the proof spend and requires a new preview.

## User flow

```mermaid
flowchart TD
  preview["Review import preview → Replace data"] --> password["Enter current Password → Continue"]
  password -->|Accepted and planning ready| apply["Proceed with the reviewed import"]
  password -->|Refused| error["Read error in password form"]
  password -->|Planning unsettled| blocked["Read notice and settle planning first"]
  password -->|Cancel| preview
```

## Code flow

```mermaid
flowchart TD
  review["ImportExport Replace data opens PasswordConfirmationDialog with import intent"] -->|Cancel| back["Return to the preview dialog"]
  review -->|Submit password with baseRevision and documentDigest| issue["PasswordConfirmationsController.store validates action, company, revision and digest intent, then checks live Owner access outside View as member; it receives no document"]
  issue --> kit["Confirm Action with Password issues proof using signIn.session.current() and rechecks live authorization via authorizePasswordConfirmation"]
  kit -->|Issued| issued["Five-minute single-use proof binds credential, identity, session, company, action and exact intent"]
  kit -->|Authorization, password or throttle refusal| refusal["Show refusal in the password dialog"]
  issue -->|Authorization or intent refused| refusal
  issued --> ready["useServerImport uses runSuspendedReplacement to check readiness and suspend writes"]
  ready -->|Planning unsettled| blocked["Surface notice without sending"]
  ready -->|Ready| send["Send document, baseRevision and proof"]
  send --> tx["ImportsController.store reparses the document and calls applyConfirmedImport to check authority and spend matching proof through Confirm Action with Password in the transaction"]
  tx -->|Expired, mismatched or stale| reject["Refuse; a rolled-back write leaves proof unspent"]
  tx -->|Accepted unchanged| same["Commit proof spend and keep existing revision/history"]
  tx -->|Accepted changed| changed["Commit proof spend and company replacement"]
  send -->|Uncertain result| boundary["Hand off to import outcome reconciliation"]
  changed --> boundary
  same --> boundary
```

See [Preview and replace company data](US-DAT-02-import-json.md#code-flow) for reconciliation after dispatch.

**Code references:** [ImportExport.tsx](../../../apps/frontend/src/components/ImportExport.tsx#L151) · [PasswordConfirmationDialog.tsx](../../../apps/frontend/src/auth/PasswordConfirmationDialog.tsx#L1) · [password_confirmation_service.ts](../../../apps/backend/app/services/auth/password_confirmation_service.ts#L53) · [Password confirmation config](../../../apps/backend/config/password_confirmations.ts#L10) · [Password confirmation rule binding](../../../apps/backend/providers/package_callbacks_provider.ts#L45) · [password_confirmations_controller.ts](../../../apps/backend/app/controllers/password_confirmations_controller.ts#L34) · [imports_controller.ts](../../../apps/backend/app/controllers/imports_controller.ts#L23) · [company_import_service.ts](../../../apps/backend/app/services/company_import_service.ts#L143) · [import_apply.spec.ts](../../../apps/backend/tests/functional/import_apply.spec.ts#L411) · [import_apply.spec.ts](../../../apps/backend/tests/functional/import_apply.spec.ts#L554) · [import_apply.spec.ts](../../../apps/backend/tests/functional/import_apply.spec.ts#L734)
