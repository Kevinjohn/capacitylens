# US-DAT-12 — Import people, clients and projects from CSV or Excel

As an Editor, Admin or Owner, I want to import people, clients and projects from a CSV or Excel
(`.xlsx`) file with a dry-run preview so I can move off a spreadsheet without re-entering every
record by hand.

**Status:** Current
**Access:** Editor, Admin, Owner (`planning:write`)
**Entry:** Settings → Data and support → Import and export → Import CSV / Excel
**Documentation:** [Settings](../../docs/using/settings.md#import-and-export)
**Source:** [CsvImportDialog.tsx](../../../apps/frontend/src/components/import-export/CsvImportDialog.tsx); [useCsvImportFlow.ts](../../../apps/frontend/src/components/import-export/useCsvImportFlow.ts); [csv_import_service.ts](../../../apps/backend/app/services/csv_import_service.ts)
**Coverage:** [Import previews and refusals](../../../apps/backend/tests/functional/csv_import.spec.ts)

## Acceptance criteria

- Editors, Admins and Owners can open **Import CSV / Excel**, choose **People**, **Clients** or
  **Projects**, and download a starter UTF-8 CSV template for the chosen record type. Viewers do not
  see the control and receive 403 from the server endpoints.
- Choosing a `.csv` or `.xlsx` file runs a stateless server-side dry-run preview (bounded to 512 KiB,
  500 data rows, 32 columns, and archive decompression/XML limits for `.xlsx`; CSV is sent as JSON
  and `.xlsx` uses post-auth guarded multipart intake without global bodyparser auto-processing)
  that lists every row as **Add**, **Skip** (already present or duplicated in the file) or **Error**
  (formula prefix, unsupported character, a name with fewer than 2 letters or digits, invalid
  colour/working days, unknown/archived client, or a client or discipline name that several records
  share). Legacy `.xls` files and password-protected workbooks are refused with one message, which
  asks for a copy without a password as `.xlsx` or CSV UTF-8.
- While any row has an error, committing is disabled in the UI and refused by the server so partial
  corrupt data is never written.
- Clients and projects match by the name the importer sees: Owners match private real names, and
  everyone else matches private code names, so a CSV preview cannot reveal a private real name.
  Projects can name the built-in **Internal** client.
- When more than one active client has the name a project row gives, or more than one discipline has
  the name a person row gives, that row is an error asking the importer to rename one first. An
  archived client with the same name does not count when an active one matches.
- A CSV file is refused when a row has more columns than the header, even if the extra ones are
  empty, because an unquoted comma may have shifted its values. The message names the row and asks
  for double quotes around any value that contains a comma. An Excel file is refused only when an
  extra cell holds a value.
- A file with a header row but no data rows is refused too. Blank rows are ignored, including CSV
  rows whose empty cells are quoted, and the other rows keep their row numbers.
- When the import will create disciplines, the preview says how many and that **Use disciplines** in
  Settings shows them if they are hidden. The import does not change that setting.
- The preview filter matches the row number, record, result label and details shown.
- Confirming a valid preview atomically inserts the new rows (and any new disciplines named by
  imported people) against the previewed company revision, records an audit entry, advances the
  planning revision and refreshes the UI. A stale revision is refused with 409.

## User flow

```mermaid
flowchart TD
  open["Settings → Import CSV / Excel"] --> pick["Choose People, Clients or Projects"]
  pick --> template["Optionally download starter CSV template"]
  pick --> file["Choose a UTF-8 CSV or .xlsx file"]
  file -->|Refused| refused["Read the reason, fix the file and choose again"]
  file -->|Accepted| preview["Server dry-run preview (Add / Skip / Error)"]
  preview --> errors["Errors present: fix the file and choose again"]
  preview --> clean["No errors: Add N records atomically"]
  clean --> refresh["Company schedule refreshes with new records"]
```
