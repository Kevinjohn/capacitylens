# US-SET-25 — Add example data

As an Owner or Admin, I want to add example data to an empty company so that I can explore a working setup.

**Status:** Current
**Access:** Owner or Admin with member management permission, outside View as member.
**Entry:** Settings → Data and support → Add example data, or Getting started → Explore with example data
**Documentation:** [Settings](../../docs/using/settings.md#example-data)
**Source:** [SettingsDataSection.tsx](../../../apps/frontend/src/components/settings/SettingsDataSection.tsx)

## Acceptance criteria

- **Add example data** is available to Owner/Admin on an empty server-backed company, excluding the built-in Internal client. Both entry points explain that the examples are ordinary editable company records. In **Add example data?**, choose **No** to leave the company empty or **Add example data** to confirm. Both buttons are disabled while the request is busy.
- The example bookings use the company’s current planning week and the next. A configured fixed date takes precedence for demonstrations and tests. The examples remain in this company after reload. [The disposable demo](../data/US-DAT-06-seed-and-no-reseed.md) uses separate temporary storage.
- On success, look for **Example data added.** If the result is uncertain, check the refreshed schedule before trying again. If the refresh fails, reload before making further changes.
- On a full planning read, the server sets `exampleDataAvailable` to false under View as member or without `members:manage`. Any booking, resource, project or client other than the built-in Internal client blocks the offer. Archived resources, projects and clients count.
- The browser shows the offer only with `members:manage`, no active qualifying rows and `planning.exampleDataAvailable === true`. The server checks permission and company contents again in the transaction before inserting examples.

## User flow

```mermaid
flowchart TD
  A["Open Settings or Getting started in an eligible empty company"] --> B["Select Add example data or Explore with example data"]
  B --> CONFIRM{"Add example data?"}
  CONFIRM -->|No| EMPTY["Keep the company empty"]
  CONFIRM -->|Add example data| C{"What happened?"}
  C -->|Added and refreshed| D["See Example data added and explore the schedule"]
  C -->|Blocked or refused| E["Read the error and check company readiness"]
  C -->|Result uncertain| F["Check the schedule before trying again"]
  C -->|Refresh failed| G["Reload before making more changes"]
```

## Code flow

```mermaid
flowchart TD
  settings["useExampleData checks members:manage, no active qualifying rows, and planning.exampleDataAvailable === true"] -->|False or pending| hidden["Leave Add example data hidden"]
  settings -->|True| button["Settings or Getting started shows the offer"]
  button --> dialog["requestAdd opens ExampleDataConfirmation"]
  dialog -->|No| close["Close without sending"]
  dialog -->|Add example data| suspend["runSuspendedReplacement checks planning readiness and suspends writes"]
  suspend -->|Blocked| blocked["Show planning notice without dispatch"]
  suspend -->|Ready| post["companyDataRequests.addExampleData calls ExampleDataController.store"]
  post --> tx["Check members:manage and recheck company contents, including archived records and all bookings"]
  tx -->|Refused or incompatible data| refusal["Show error and release planning suspension"]
  tx -->|Eligible| seed["buildExampleCompany uses fixedToday or the resolved calendar date and company week start"]
  seed --> write["Insert example rows, record exampleData audit and advance revision in the transaction"]
  write -->|HTTP 201| canonical["Refresh planning with a fresh authoritative read"]
  post -->|Commit uncertain| canonical
  post -->|Company context changed before reply| silent["reportExampleData skips the notice"]
  canonical -->|Company context changed during refresh| silent
  canonical -->|Confirmed commit and read succeeded| done["Release suspension and show added notice"]
  canonical -->|Uncertain commit and read succeeded| feedback["Release suspension and show failure notice"]
  canonical -->|Read failed| reload["Keep suspension and ask for reload"]
```

**Code references:** [Eligibility and request](../../../apps/frontend/src/components/settings/useExampleData.ts) · [Confirmation](../../../apps/frontend/src/components/settings/ExampleDataConfirmation.tsx) · [First booking](../../../apps/frontend/src/components/GettingStarted.tsx) · [planning_service.ts](../../../apps/backend/app/services/planning_service.ts#L160) · [example_company.ts](../../../apps/backend/app/services/example_company.ts#L246) · [StateRepositoryService allocation query](../../../apps/backend/app/services/state_repository_service.ts#L84) · [Allocation model](../../../apps/backend/app/models/allocation.ts#L10) · [example_data_controller.ts](../../../apps/backend/app/controllers/example_data_controller.ts#L8) · [example_data_service.ts](../../../apps/backend/app/services/example_data_service.ts#L53) · [Eligibility tests](../../../apps/backend/tests/functional/planning/example_data_availability.spec.ts) · [Active and archived data on POST](../../../apps/backend/tests/functional/data_routes.spec.ts#L416-L466) · [suspendedReplacement.ts](../../../apps/frontend/src/store/suspendedReplacement.ts#L54)
