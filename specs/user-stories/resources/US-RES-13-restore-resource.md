# US-RES-13 — Restore an archived resource

As an Editor, I want to restore an archived resource so that it returns to active resource views.

**Status:** Current
**Access:** Real Editor, Admin or Owner identity with resolved `planning:write` permission and ready planning context; Viewer and view-as sessions have no archive recovery section
**Entry:** Resources screen → Archived → Restore
**Documentation:** [Resources guide](../../docs/using/resources.md)
**Source:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived resource has an accessible **Restore** control. Restore controls are disabled during the operation. For all three roles the list is hidden while planning is writing and returns when planning is ready and the archive read supplies rows. A successful restore clears the direct archive. The resource and its eligible work can appear when the resource kind and its dependencies are visible.
- A row hidden only by an archived parent reads **Hidden because {type} {name} is archived.** and offers **View archived parent**, which opens the parent’s archived row; restoring the parent reveals descendants that remain active.
- Archived resources appear in non-empty kind and engagement groups. When multiple groups exist, **All** and group tabs filter the view while preserving each group’s search and page. A group with more than 10 rows has a name search and pages 25 rows at a time; no matches show **Nothing matches** with **Clear search**.

Selecting **Restore** on a directly archived row queues the write immediately. Archive results carry no row timestamp, so a restore from the archive list sends no `expectedUpdatedAt` when the row is absent from the active slice. The server verifies company scope and current archive status.

## User flow

```mermaid
flowchart TD
  A["Select Archived on Resources"] --> B{"Real identity, permission and planning context"}
  B -->|Viewer, view-as, unresolved or not ready| NO["No archive section or recovery read"]
  B -->|Editor, Admin or Owner and ready| READ["Load the shared ready-only archive recovery read"]
  READ -->|Query error, including denied or failed response| LOAD["See the inline error"]
  READ -->|Rows returned| ROWS["Inspect non-empty archived resource groups; choose All or a group when multiple exist"]
  ROWS -->|More than 10 rows in a group| SEARCH["Search archived names; move through pages of 25"]
  SEARCH -->|No matches| NOMATCH["See Nothing matches; Clear search returns focus to the field"]
  SEARCH -->|Matching direct archive| C
  ROWS -->|Direct archive| C["Select Restore"]
  ROWS -->|Hidden only by an archived parent| E["Select View archived parent and restore the parent there"]
  C -->|Acknowledged| D["Resource becomes active wherever its dependencies and kind are visible"]
  C -->|Refused or unconfirmed| G["Notice shows the problem. Check current planning data before retrying"]
  C -->|Company left before dispatch| OUT["No restore starts"]
```
