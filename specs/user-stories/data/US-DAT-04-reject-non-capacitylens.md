# US-DAT-04 — Reject invalid import files

As an Owner, I want invalid import files rejected so that an accidental selection cannot replace my data.

**Status:** Current
**Access:** Owner
**Entry:** Settings → Data and support → Import and export → Import JSON
**Documentation:** [Settings](../../docs/using/settings.md#import-and-export)
**Source:** [ImportExport.tsx](../../../apps/frontend/src/components/ImportExport.tsx)

## Acceptance criteria

- The importer accepts only a full (not redacted) `capacitylens-beta` schema version 2 export whose records pass source and destination validation. The request envelope rejects undeclared fields, while the document parser discards undeclared document properties. Invalid supplied portable values are refused. Preparation rebinds the validated company scope to the destination and normalises accepted text for storage.
- A file that is not valid JSON or fails these checks is refused with an error before anything is replaced; current company data remains intact.

## User flow

```mermaid
flowchart TD
  choose["Import JSON → Choose a file"] --> check["Check the CapacityLens beta export format"]
  check --> invalid["Invalid or foreign file: see an error; current data remains"]
  check --> valid["Valid file: review the preview before replacement"]
```

## Code flow

```mermaid
flowchart TD
  entry["ImportExport offers import with company:import"] --> file["useImportFlow reads the file and parses JSON"]
  file -->|Cannot read or parse| notice["Show a notice before requesting a preview"]
  file -->|Current parsed selection| request["Request the server preview"]
  request --> contract["ImportPreviewsController.store validates the request and uses readRequestDocument to check schema and source rows"]
  contract -->|Malformed or unsupported| refusal["ImportPreview shows refusal without Replace data"]
  contract -->|Document parsed| access["withActor checks current Owner access"]
  access -->|Refused| refusal
  access -->|Allowed| destination["previewCompanyImport requires a full file, rebinds scope and normalises accepted text before checking destination links and ID collisions"]
  destination -->|Redacted, invalid full data or destination conflict| refusal
  destination -->|Valid| valid["Return read-only preview summary and base revision"]
  valid --> review["Choose Replace data to open password confirmation"]
  review --> boundary["ImportsController.store rechecks proof and applyCompanyImport rechecks revision and destination in its transaction"]
```

See [Preview and replace company data](US-DAT-02-import-json.md#code-flow) for the apply outcomes.

**Code references:** [ImportExport.tsx](../../../apps/frontend/src/components/ImportExport.tsx#L95) · [useImportFlow.ts](../../../apps/frontend/src/components/import-export/useImportFlow.ts#L101) · [ImportPreview.tsx](../../../apps/frontend/src/components/import-export/ImportPreview.tsx#L18) · [import_previews_controller.ts](../../../apps/backend/app/controllers/import_previews_controller.ts#L25) · [company_import_service.ts](../../../apps/backend/app/services/company_import_service.ts) · [company_export.ts](../../../apps/backend/app/services/export/company_export.ts) · [prepareCompanyImport](../../../apps/backend/app/services/export/company_export.ts) · [import_apply.spec.ts](../../../apps/backend/tests/functional/import_apply.spec.ts#L214) · [import_apply.spec.ts](../../../apps/backend/tests/functional/import_apply.spec.ts#L235)
