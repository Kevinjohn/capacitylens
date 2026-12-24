# US-DAT-07 — Preserve private names safely in export and import

As an Owner, I want private names preserved safely in export and import so that confidential identities remain protected and restorable.

**Status:** Current
**Access:** Owner for import; role-tiered export
**Entry:** Settings → Data and support → Import and export
**Documentation:** [Settings](../../docs/using/settings.md#import-and-export)
**Source:** [company_import_service.ts](../../../apps/backend/app/services/company_import_service.ts)

## Acceptance criteria

- Owner exports keep each private client’s or project’s real name and code name, so they can be imported. Other roles’ exports are marked redacted: a private record’s name is replaced by its quoted code name and the separate code name is left empty.
- A redacted export cannot replace company data; invalid private fields are rejected.

## User flow

```mermaid
flowchart TD
  export["Export company data"] --> owner["Owner export preserves private names"]
  export --> other["Other roles receive projected names"]
  owner --> full["Full export can be imported"]
  other --> redacted["Redacted export is refused for import"]
  full --> invalid["Invalid private-name fields are refused before replacement"]
```
