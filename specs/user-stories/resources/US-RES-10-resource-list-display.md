# US-RES-10 — The resource list display

As a company member, I want a scannable resource roster so that I can find people and priority resources quickly.

**Status:** Current
**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher
**Entry:** Resources screen → resource lists
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceListContent.tsx](../../../apps/frontend/src/components/resources/ResourceListContent.tsx) · [useResourceListModel.ts](../../../apps/frontend/src/components/resources/useResourceListModel.ts)

## Acceptance criteria

- The page explains that Resources are scheduled people and Team membership controls sign-in. On narrow screens, supporting details sit below the name so row actions stay available.
- When multiple groups are available, the tabs start with **All** selected, followed by the available group names. **All** shows all groups; selecting a group shows only it. Each group keeps its search and page. Existing links open the corresponding group, and browser Back and Forward restore earlier selections. The tabs are hidden when only one group is available. This applies to grouped archived Resources too. **Active** and **Archived** mark the selected list with an underline and a tinted background. The archive box moves a scheduling record out of active use. It does not suspend a sign-in.

- The Resources screen lists people first; **Placeholders** appears only when Show placeholders is on and **External** only when Show external resources is on. People split into **Studio** and **Supplementary** when an active Supplementary person exists.
- For Editors, Admins and Owners, people and external-party rows show a favourite toggle; placeholders do not. Favourites sort first, then rows sort by displayed name with stable IDs breaking ties, within People (or Studio and Supplementary) and within External. When grouped, Studio precedes Supplementary.
- With no people, the list shows **No resources yet.**; when no resources of any kind are visible it adds **Add your first resource** for Editors and above.
- Each visible section (People, or Studio and Supplementary, Placeholders, External) pages 25 rows and has independent search state once it holds more than 10 rows. Search fields are named after their headings: **Search Resources**, **Search Studio**, **Search Supplementary**, **Search Placeholders** or **Search External**. A search matches the displayed name and visible metadata (job title and discipline when shown); External search matches the displayed name and job title. Searches ignore case and return that section to its first page; no match shows **Nothing matches** with **Clear search**, distinct from the section's empty state. A longer list has a footer with its range, **Previous**, page numbers and **Next**; the footer is hidden when all matching rows fit on one page.

## User flow

```mermaid
flowchart TD
  A["Open Resources with All selected by default"] --> PEOPLE{"Any people in the roster?"}
  A -->|Choose a group when multiple are available| ONLY["Show only that group; keep searches and page numbers"]
  ONLY -->|Choose All| A
  ONLY -->|Back or Forward| PREVIOUS["Restore an earlier group selection"]
  PEOPLE -->|Yes| C{"Supplementary people present?"}
  C -->|Yes| D["Browse Studio and Supplementary with favourites first"]
  C -->|No| E["Browse the combined list with favourites first"]
  D -->|Section has more than 10 rows| DS["Search that section by displayed name, job title or visible discipline"]
  D -->|More than 25 matching rows| DP["Move through that section's pages"]
  E -->|More than 10 rows| ES["Search Resources by displayed name, job title or visible discipline"]
  E -->|More than 25 matching rows| EP["Move through the People pages"]
  PEOPLE -->|No| EMPTY["No resources yet"]
  EMPTY -->|Every visible kind is empty and role can write| ADD["Add your first resource"]
  A -->|Show placeholders enabled| PH["Browse Placeholders"]
  A -->|Show external resources enabled| EXT["Browse External with favourites first"]
  PH -->|More than 10 rows| PS["Search Placeholders by placeholder name, job title or visible discipline"]
  PH -->|More than 25 matching rows| PP["Move through the Placeholder pages"]
  EXT -->|More than 10 rows| XS["Search External by displayed name or job title"]
  EXT -->|More than 25 matching rows| XP["Move through the External pages"]
  DS -->|No matches| NOMATCH["See Nothing matches; Clear search restores focus and page 1"]
  ES -->|No matches| NOMATCH
  PS -->|No matches| NOMATCH
  XS -->|No matches| NOMATCH
  A --> ROLE{"Can edit planning?"}
  ROLE -->|Yes| EDIT["Eligible rows show edit and archive actions. People and externals can be favourited"]
  ROLE -->|No| READ["Read the roster and shared ordering"]
```

## Code flow

```mermaid
flowchart TD
  LIST["ResourceList → useResourceListModel reads useActiveScopedData and company settings"] --> GROUP["hasResourceEngagementGrouping → partitionResources → createResourceComparator orders Studio before Supplementary when grouped, then favourites and displayed name with ID tie-break"]
  GROUP --> PEOPLE{"PeopleSections sees active Supplementary grouping?"}
  PEOPLE -->|Yes| SPLIT["Show Studio and Supplementary sections"]
  PEOPLE -->|No| COMBINED["Render people rows together"]
  GROUP --> KINDS["ResourceListContent renders independent PlaceholderSection and ExternalResourceSection lists when each setting allows"]
  ROWS --> PAGED["ResourceRows searches display name and job title or enabled discipline; ExternalResourceSection searches name and job title; each useClientPagedList resets page 1 and slices 25 rows"]
  KINDS --> PAGED
  PAGED -->|No search matches| NOMATCH["ClientPagedListContent shows Nothing matches and Clear search restores input focus"]
  PAGED -->|Rows match| FOOTER["ClientPagedListContent shows page range and controls only when another page is needed"]
  COMBINED --> EMPTY{"Any visible people?"}
  EMPTY -->|yes| ROWS["Render available rows or section-specific empty message"]
  EMPTY -->|no| NOPEOPLE["ResourceRows renders No resources yet"]
  NOPEOPLE -->|all enabled kinds empty and writer| ACTION["Offer Add your first resource"]
  SPLIT --> ROWS
  KINDS --> ROWS
```

Viewer and view-as-member can read the same roster and ordering. Edit authority gates row mutations and empty-state create actions. `ResourceRows` passes content to `EntityRows`, which renders the resolved name, placeholder badge and available job title or discipline metadata. External rows show their company and descriptor. People and external rows rank favourites before display name within the applicable section. Placeholder sorting does not use favourites.

**Code references:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx#L22) · [ResourceListContent.tsx](../../../apps/frontend/src/components/resources/ResourceListContent.tsx#L26) · [ResourceListContent.tsx](../../../apps/frontend/src/components/resources/ResourceListContent.tsx#L66) · [ResourceListContent.tsx](../../../apps/frontend/src/components/resources/ResourceListContent.tsx#L163) · [useResourceListModel.ts](../../../apps/frontend/src/components/resources/useResourceListModel.ts#L16) · [ClientPagedListContent](../../../apps/frontend/src/components/common/ClientPagedListContent.tsx) · [useClientPagedList](../../../apps/frontend/src/components/common/useClientPagedList.ts) · [selectors.ts](../../../apps/frontend/src/store/selectors.ts#L57) · [resourceGrouping.ts](../../../apps/frontend/src/lib/resourceGrouping.ts#L117) · [ExternalResourceSection.tsx](../../../apps/frontend/src/components/resources/ExternalResourceSection.tsx#L21) · [ResourceList.test.tsx](../../../apps/frontend/src/components/resources/ResourceList.test.tsx#L300)
