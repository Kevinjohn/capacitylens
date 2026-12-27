# US-SET-25 — Add example data

As an Owner or Admin, I want to add example data to an empty company so that I can explore a working setup.

**Status:** Current
**Access:** Owner or Admin with member management permission, outside View as member.
**Entry:** Settings → Data and support → Add example data, or Getting started → Explore with example data
**Documentation:** [Settings](../../docs/using/settings.md#example-data)
**Source:** [SettingsDataSection.tsx](../../../apps/frontend/src/components/settings/SettingsDataSection.tsx)

## Acceptance criteria

- **Add example data** is available to Owner/Admin on an empty server-backed company, excluding the built-in Internal client. Both entry points explain that the examples are ordinary editable company records. In **Add example data?**, choose **No** to leave the company empty or **Add example data** to confirm. Both buttons are disabled while the request is busy.
- The example bookings run from the company’s current planning week into the next, on the company’s working days. A week shorter than five days can carry them further. Closures are not avoided. A configured fixed date takes precedence for demonstrations and tests. The examples remain in this company after reload. [The disposable demo](../data/US-DAT-06-seed-and-no-reseed.md) uses separate temporary storage.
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
