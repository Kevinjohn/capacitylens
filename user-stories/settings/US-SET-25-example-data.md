# US-SET-25 — Add example data

As an Owner or Admin, I want to add example data to an empty company so that I can explore a working setup.

**Status:** Current
**Access:** Owner, Admin
**Entry:** Settings → Data and support → Add example data, or Getting started → Explore with example data
**Documentation:** [Settings](../../docs-src/using/settings.md#data-and-support)
**Source:** [SettingsDataSection.tsx](../../apps/frontend/src/components/settings/SettingsDataSection.tsx)

## Acceptance criteria

- **Add example data** is available to Owner/Admin on an empty server-backed company, excluding the built-in Internal client. Both entry points explain that the examples are ordinary editable company records. Cancelling leaves the company empty. Confirming adds example bookings for the current planning week and the next.
- The server computes `exampleDataAvailable` on full planning reads from the inactive-inclusive company rows (false under View as member or for non-managers). The browser gates the offer on `members:manage`, no active qualifying rows, and `planning.exampleDataAvailable === true`. The server checks again before inserting. Resources, clients other than Internal and projects count even if archived. The allocation read excludes soft-deleted bookings, so those bookings do not block the offer or the request.

## User flow

```mermaid
flowchart TD
A["Owner or Admin opens an empty server-backed company"] --> B["Select Add example data in Settings or Explore with example data in Getting started"]
B --> CONFIRM{"Add editable example records?"}
CONFIRM -->|Cancel| EMPTY["Keep the company empty"]
CONFIRM -->|Confirm| C{"Request accepted?"}
C -->|yes| D["Explore the example planning data"]
C -->|no| E["Read the error and resolve loading or existing-data conditions"]
```

## Code flow

```mermaid
flowchart TD
  settings["useExampleData checks members:manage, no active qualifying rows, and planning.exampleDataAvailable === true"] -->|False or pending| hidden["Leave Add example data hidden"]
  settings -->|True| button["Settings or Getting started shows the offer"]
  button -->|Confirm| suspend["runSuspendedReplacement checks planning readiness and suspends writes"]
  suspend -->|Blocked| blocked["Show planning notice without dispatch"]
  suspend -->|Ready| post["companyDataRequests.addExampleData calls ExampleDataController.store"]
  post --> tx["withActor checks live members:manage; addExampleData includes archived rows and reads allocations with the default soft-delete filter"]
  tx -->|Refused or incompatible data| refusal["Show error and release planning suspension"]
  tx -->|Eligible| write["Insert example rows, record exampleData company audit and advance revision"]
  write -->|HTTP 201| canonical["Refresh planning with a fresh authoritative read"]
  post -->|Commit uncertain| canonical
  canonical -->|Confirmed commit and read succeeded| done["Release suspension and show added notice"]
  canonical -->|Uncertain commit and read succeeded| feedback["Release suspension and show failure notice"]
  canonical -->|Read failed| reload["Keep suspension and ask for reload"]
```

**Code references:** [Eligibility and request](../../apps/frontend/src/components/settings/useExampleData.ts) · [Confirmation](../../apps/frontend/src/components/settings/ExampleDataConfirmation.tsx) · [First booking](../../apps/frontend/src/components/GettingStarted.tsx) · [planning_service.ts](../../apps/backend/app/services/planning_service.ts#L211) · [example_company.ts](../../apps/backend/app/services/example_company.ts#L246) · [StateRepositoryService allocation query](../../apps/backend/app/services/state_repository_service.ts#L84) · [Allocation model](../../apps/backend/app/models/allocation.ts#L11) · [example_data_controller.ts](../../apps/backend/app/controllers/example_data_controller.ts#L8) · [example_data_service.ts](../../apps/backend/app/services/example_data_service.ts#L47) · [SettingsDataSection.test.tsx](../../apps/frontend/src/components/settings/SettingsDataSection.test.tsx#L91) · [suspendedReplacement.ts](../../apps/frontend/src/store/suspendedReplacement.ts#L54)
