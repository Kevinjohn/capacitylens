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
