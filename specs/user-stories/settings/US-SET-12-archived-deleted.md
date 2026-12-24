# US-SET-12 — Review archived records

As a company Editor, I want to find archived records on their owning pages so that I can see what can be restored and what depends on a parent.

**Status:** Current
**Access:** Owner, Admin and Editor with a resolved real-member `planning:write` projection; Viewers and View as member have no browser section. The query also waits for the selected company’s planning phase to be ready and requires the same active actor and effective actor. The server independently checks live `planning:write`; only Owners and Admins (`members:manage`) receive resource job titles.
**Entry:** Resources, Clients, Projects or Activities → Archived
**Documentation:** [Settings](../../docs/using/settings.md)
**Source:** [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx); [useArchiveRecovery.ts](../../../apps/frontend/src/hooks/useArchiveRecovery.ts)

## Acceptance criteria

- The page opens on **Active**. Editors, Admins and Owners can switch to **Archived** when the page
  has archive recovery rows. Viewers and view-as sessions have no archive switch. After a restore, focus returns to **Active** when a successful read finds no recovery rows left on this page. A row still hidden by a parent stays in recovery.
- An archived row can show **Restore**, even when an archived parent would still hide the restored row. An otherwise active row hidden by a parent shows that reason and a link when available, with restoration offered on the parent.
- Each archived list, and each archived resource group, pages 25 rows with its own footer and, above 10 rows, its own case-insensitive name search: **Search Archived clients**, **Search Archived projects**, **Search Archived activities**, **Search Archived Studio**, **Search Archived Supplementary**, **Search Archived External** or **Search Archived placeholders**. Search resets that list to page 1. A search without matches shows **Nothing matches** with **Clear search**, which restores focus to the search field. The footer is hidden when all matching rows fit on one page.
- Owners and Admins see resource job titles and **Anonymise** on directly archived resources; Editors see identity labels only. Archive read errors show inline.
- While planning is writing or its projection is not ready, the archive query is disabled and the archived rows are absent. When enabled, all three roles use the same read and inline query-error behavior; role differences affect only projected resource details and the separately authorised **Anonymise** action.
- Follow the owning story for an action. Client, Project and Resource archive and restore use the lifecycle commands. [Activities archive](../activities/US-ACT-04-delete-activity-cascade.md) uses the Activities list action. Individual [resource anonymisation](../resources/US-RES-16-anonymise-resource.md) is a separate authorised archived-resource action. [Anonymise all people](US-SET-26-anonymise-all-people.md) is the separate company-wide action in Settings.

## User flow

```mermaid
flowchart TD
  open["Open the relevant Resource or catalogue page on Active"] --> archived{"Archived section available?"}
  archived -->|No eligible rows| hidden["Section is absent"]
  archived -->|Read failed| error["See an inline recovery error"]
  archived -->|Rows available| row["Select Archived and read the row or parent warning"]
  row -->|More than 10 rows in this list| search["Search this archived list by row name; results return to page 1"]
  row -->|More than 25 matching rows| pages["Move through this list's pages"]
  search -->|No matches| noMatches["See Nothing matches; Clear search restores focus and page 1"]
  row -->|Archived row| restore["Restore if offered"]
  restore -->|Read finds no remaining recovery rows| active["Return to Active and focus the active view"]
  row -->|Hidden by archived parent| parent["Follow the parent link; its owning list selects Archived and opens the page containing that parent"]
  row -->|Authorised archived resource action| anonymise["Review individual anonymisation"]
```
