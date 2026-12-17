# US-DAT-01 — Export company data

As a company member, I want to export company data so that I can inspect or move a portable copy.

**Status:** Current
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Settings → Data and support → Import and export → Export JSON
**Documentation:** [Settings](../../docs/using/settings.md#import-and-export)
**Source:** [ImportExport.tsx](../../../apps/frontend/src/components/ImportExport.tsx)

## Acceptance criteria

- Expand **Import and export** to find **Export JSON**. The download is `capacitylens-data.json`, a version 2 beta export of the selected company. For a fresh-install restore, export as the source Owner so the document is full and importable.
- The server builds the file for the effective reader's role, including during **View as member**. Owner and Admin exports include archived records; Editor and Viewer exports contain the active records. Owners get real private names; other roles get the code names they see.
- While export is running or an import is applying or reconciling, **Export JSON** is disabled. A refusal or download failure shows an error notice and the control becomes available again.
- The export excludes identities, memberships, sessions, admission records and device preferences.

## User flow

```mermaid
flowchart TD
  open["Settings → Data and support → Import and export"] --> export["Export JSON"]
  export --> download["Download capacitylens-data.json"]
  export --> error["Refused or failed export: see an error notice"]
```

## Code flow

```mermaid
flowchart TD
  entry["Export JSON in ImportExport calls useExportOperation.exportData"] --> request["Request the active company's server export"]
  request --> scope["CompanyExportController.show uses withActor and resolvePlanningAccess"]
  scope -->|Verified effective reader| read["Read scoped rows in the transaction; mayReadInactive checks members:manage capability of the effective stored role"]
  read --> exportDoc["projectStateForReader projects private fields; serialize version 2 as full for Owner or redacted for other roles"]
  exportDoc --> response["Return JSON attachment with the download filename"]
  response --> download["downloadTextFile saves capacitylens-data.json"]
  scope -->|Refusal| error["Show an export error notice"]
  request -->|Request failure| error
  exportDoc -->|Validation error| error
  download -->|Download failure| error
```

**Code references:** [useExportOperation.ts](../../../apps/frontend/src/components/import-export/useExportOperation.ts#L16) · [company_export_controller.ts](../../../apps/backend/app/controllers/company_export_controller.ts#L35) · [export.ts](../../../apps/backend/start/routes/export.ts) · [state_repository_service.ts](../../../apps/backend/app/services/state_repository_service.ts#L28) · [company_export.ts](../../../apps/backend/app/services/export/company_export.ts) · [company_export.spec.ts](../../../apps/backend/tests/functional/company_export.spec.ts#L37) · [planning_access_service.ts](../../../apps/backend/app/services/planning/planning_access_service.ts#L34)
