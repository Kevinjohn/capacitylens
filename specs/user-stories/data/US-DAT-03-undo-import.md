# US-DAT-03 — Keep imported data outside undo history

As an Owner, I want imports to stay outside undo history so that an accidental undo cannot replace imported company data.

**Status:** Current
**Access:** Owner
**Entry:** After import → Undo/Redo
**Documentation:** [Settings](https://kevinjohn.github.io/capacitylens/using/settings.html#beta-import-contract)
**Source:** [ImportExport.tsx](../../../apps/frontend/src/components/ImportExport.tsx)

## Acceptance criteria

- A changed import clears Undo/Redo history and retained deletion/recovery groups. Undo and Redo are unavailable after the app reads the replacement, so neither can reverse it or reach earlier changes. An unchanged import spends the confirmation while retaining the prior revision and history.

## User flow

```mermaid
flowchart TD
  import["Confirm and finish import"] -->|Changed| replace["See replacement data after the follow-up read"]
  replace --> undo["Undo and Redo are unavailable"]
  import -->|Unchanged| same["Keep the available history"]
```

## Code flow

```mermaid
flowchart TD
  submit["useServerImport sends the reviewed document, revision and proof"] --> tx["ImportsController.store checks the current Owner and consumes proof in the apply transaction"]
  tx --> check["applyCompanyImport checks base revision, destination and portable fingerprint"]
  check -->|Stale or invalid destination| refused["Roll back the proof spend and keep history"]
  check -->|Unchanged| noop["Commit proof spend and return existing revision without changing history"]
  noop --> resume["runSuspendedReplacement resumes writes without a replacement refresh"]
  check -->|Changed| remove["discardRestorationGroups and discardHistory for the company"]
  remove --> commit["Replace rows, write audit and advance planning revision"]
  commit --> refresh["runSuspendedReplacement requests a fresh planning read"]
  submit -->|Commit uncertain| refresh
  refresh -->|Read accepted| cache["planningCache uses server history availability for Undo and Redo"]
  refresh -->|Read failed| reload["Keep writes suspended and require reload"]
```

See [Preview and replace company data](US-DAT-02-import-json.md#code-flow) for the dispatch, refusal and recovery branches.

**Code references:** [useServerImport.ts](../../../apps/frontend/src/components/import-export/useServerImport.ts#L46) · [imports_controller.ts](../../../apps/backend/app/controllers/imports_controller.ts#L23) · [company_import_service.ts](../../../apps/backend/app/services/company_import_service.ts#L151) · [suspendedReplacement.ts](../../../apps/frontend/src/store/suspendedReplacement.ts#L101) · [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts#L225) · [import_apply.spec.ts](../../../apps/backend/tests/functional/import_apply.spec.ts#L263) · [import_apply.spec.ts](../../../apps/backend/tests/functional/import_apply.spec.ts#L329)
