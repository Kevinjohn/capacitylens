# US-RES-10 — The resource list display

As a company member, I want a scannable resource roster so that I can find people and priority resources quickly.

**Status:** Current
**Access:** Viewer, Editor, Admin or Owner; editing actions require Editor or higher
**Entry:** Resources screen → resource lists
**Documentation:** [Guide](../../docs-src/using/resources.md)
**Source:** [ResourceListContent.tsx](../../apps/frontend/src/components/resources/ResourceListContent.tsx) · [useResourceListModel.ts](../../apps/frontend/src/components/resources/useResourceListModel.ts)

## Acceptance criteria

- The Resources screen lists people first; **Placeholders** appears only when Show placeholders is on and **External** only when Show external resources is on. People split into **Studio** and **Supplementary** when an active Supplementary person exists.
- For Editors, Admins and Owners, people and external-party rows show a favourite toggle; placeholders do not. Favourites sort first within People (or Studio and Supplementary) and within External.
- With no people, the list shows **No resources yet.**; when no resources of any kind are visible it adds **Add your first resource** for Editors and above.

## User flow

```mermaid
flowchart TD
  A["Open Resources"] --> PEOPLE{"Any people in the roster?"}
  PEOPLE -->|Yes| C{"Supplementary people present?"}
  C -->|Yes| D["Browse Studio and Supplementary with favourites first"]
  C -->|No| E["Browse the combined list with favourites first"]
  PEOPLE -->|No| EMPTY["No resources yet"]
  EMPTY -->|Every visible kind is empty and role can write| ADD["Add your first resource"]
  A -->|Show placeholders enabled| PH["Browse Placeholders"]
  A -->|Show external resources enabled| EXT["Browse External with favourites first"]
  A --> ROLE{"Can edit planning?"}
  ROLE -->|Yes| EDIT["Eligible rows show edit and archive actions. People and externals can be favourited"]
  ROLE -->|No| READ["Read the roster and shared ordering"]
```

## Code flow

```mermaid
flowchart TD
  LIST["ResourceList → useResourceListModel reads useActiveScopedData and company settings"] --> GROUP["hasResourceEngagementGrouping → partitionResources → createResourceComparator"]
  GROUP --> PEOPLE{"PeopleSections sees active Supplementary grouping?"}
  PEOPLE -->|Yes| SPLIT["Show Studio and Supplementary sections"]
  PEOPLE -->|No| COMBINED["Render people rows together"]
  GROUP --> KINDS["ResourceListContent renders PlaceholderSection or ExternalResourceSection when each setting allows"]
  COMBINED --> EMPTY{"Any visible people?"}
  EMPTY -->|yes| ROWS["Render available rows or section-specific empty message"]
  EMPTY -->|no| NOPEOPLE["ResourceRows renders No resources yet"]
  NOPEOPLE -->|all enabled kinds empty and writer| ACTION["Offer Add your first resource"]
  SPLIT --> ROWS
  KINDS --> ROWS
```

Viewer and view-as-member can read the same roster and ordering. Edit authority gates row mutations and empty-state create actions. `ResourceRows` passes content to `EntityRows`, which renders the resolved name, placeholder badge and available job title or discipline metadata. External rows show their company and descriptor. People and external rows rank favourites before display name within the applicable section. Placeholder sorting does not use favourites.

**Code references:** [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx#L16) · [ResourceListContent.tsx](../../apps/frontend/src/components/resources/ResourceListContent.tsx#L24) · [ResourceListContent.tsx](../../apps/frontend/src/components/resources/ResourceListContent.tsx#L41) · [ResourceListContent.tsx](../../apps/frontend/src/components/resources/ResourceListContent.tsx#L137) · [useResourceListModel.ts](../../apps/frontend/src/components/resources/useResourceListModel.ts#L16) · [selectors.ts](../../apps/frontend/src/store/selectors.ts#L57) · [resourceGrouping.ts](../../apps/frontend/src/lib/resourceGrouping.ts#L117) · [ExternalResourceSection.tsx](../../apps/frontend/src/components/resources/ExternalResourceSection.tsx#L20) · [ResourceList.test.tsx](../../apps/frontend/src/components/resources/ResourceList.test.tsx#L213)
