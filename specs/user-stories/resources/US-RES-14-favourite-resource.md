# US-RES-14 — Favourite a resource

As an Editor, I want to favourite or unfavourite a resource so that priority people stay prominent in the roster.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → resource row → favourite button
**Documentation:** [Resources guide](../../docs/using/resources.md)
**Source:** [FavouriteButton.tsx](../../../apps/frontend/src/components/resources/FavouriteButton.tsx) · [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx) · [ExternalResourceSection.tsx](../../../apps/frontend/src/components/resources/ExternalResourceSection.tsx)

## Acceptance criteria

- The accessible favourite button requests a change to the selected resource’s shared favourite state. The displayed star and ordering follow the current planning rows.
- The toggle reads **Add {name} to favourites** or **Remove {name} from favourites**. Favourites sort first within People (or Studio and Supplementary) and within External; favouriting does not change capacity.
- The button is not shown for placeholders or viewers.

## User flow

```mermaid
flowchart TD
  A["Resources screen"] --> B["Select favourite or unfavourite on a person or external row"]
  B -->|No change or blocked before sending| HOLD["Star keeps its current state"]
  B -->|Acknowledged| C["Star and order update from the current roster"]
  B -->|Refused| F["Notice shows the refusal"]
  B -->|Unconfirmed| CHECK["Notice asks you to check current planning data before trying again"]
```
