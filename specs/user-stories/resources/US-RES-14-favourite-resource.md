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

## Code flow

```mermaid
flowchart TD
  ROSTER["ResourceRows and ExternalResourceSection mount FavouriteButton"] --> AUTH{"useCanEdit?"}
  AUTH -->|No| READ["Star omitted. Shared order stays visible"]
  AUTH -->|Yes| BTN["FavouriteButton reads isFavourite for aria-pressed and accessible toggle label"]
  BTN --> TOGGLE["Click passes the opposite of the rendered isFavourite"]
  TOGGLE --> PATCH["updateResource builds a forward patch against the current owned row"]
  PATCH -->|missing, blocked or no diff| NOOP["No request"]
  PATCH -->|changed| SERVER{"mutatePlanning checks planning access, revision and scoped resource"}
  SERVER -->|Accepted| COMMIT["Persist forward flag, revision and audit. Planning history derives inverse from before-state"]
  SERVER -->|Confirmed refusal| ERROR["FavouriteButton shows notice. Stored flag unchanged"]
  SERVER -->|Uncertain reply| RELOAD["Planning cache reconciles with authoritative read and surfaces error"]
  COMMIT --> RECEIPT["acceptReceipt reconciles rows and history through the shared receipt fast path or fallback read"]
  RECEIPT --> ORDER["createResourceComparator uses shared favourite rank in roster and Schedule groups"]
  RELOAD -->|Current read succeeds| ORDER
  RELOAD -->|Current read fails| WAIT["Wait for normal planning read retry"]
```

Only Owner, Admin and Editor see the star. Placeholder rows omit it. This is a company-wide persisted flag; every reader sees the projected order. A stale revision triggers a planning refresh. An uncertain reply can have committed, so the canonical read, when available, determines the resulting flag. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for confirmed refusal, uncertainty and write readiness.

**Code references:** [FavouriteButton.tsx](../../../apps/frontend/src/components/resources/FavouriteButton.tsx#L12) · [ResourceListContent.tsx](../../../apps/frontend/src/components/resources/ResourceListContent.tsx#L225) · [ExternalResourceSection.tsx](../../../apps/frontend/src/components/resources/ExternalResourceSection.tsx#L75) · [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L216) · [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L351) · [resourceGrouping.ts](../../../apps/frontend/src/lib/resourceGrouping.ts#L117) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L213) · [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts#L543) · [sendPlanningIntent](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L138) · [Planning transport](../../../apps/frontend/src/data/planning/planningTransport.ts#L41) · [Planning mutation route](../../../apps/backend/start/routes/planning.ts#L16) · [Resource update inverse](../../../apps/backend/app/services/planning/inverse.ts#L91) · [Mutation controller](../../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../../apps/backend/app/services/planning_service.ts#L233) · [Company write authority](../../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../../apps/frontend/src/data/planning/planningCache.ts#L465) · [ResourceList.test.tsx](../../../apps/frontend/src/components/resources/ResourceList.test.tsx#L223)
