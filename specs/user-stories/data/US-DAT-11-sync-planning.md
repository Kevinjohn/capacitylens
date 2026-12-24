# US-DAT-11 — See teammates’ planning changes

As a company member, I want my open schedule to refresh after a teammate saves changes so that I can work from current planning data.

**Status:** Current
**Access:** Signed-in company member with planning read access. Live events require an EventSource-capable browser outside View as member.
**Entry:** Open company planning
**Documentation:** [Read the schedule](../../docs/using/read-the-schedule.md)
**Source:** [planningRefresh.ts](../../../apps/frontend/src/store/planningRefresh.ts) · [planningEvents.ts](../../../apps/frontend/src/data/planning/planningEvents.ts)

## Acceptance criteria

- The open planning view can pick up changes without a manual page reload. A notification prompts a normal permission-checked data read when the page is ready. Changes already reflected on the page do not trigger another read.
- If the page is loading or saving, it retains the latest announced revision and checks for updates once ready. An accepted newer remote revision clears this page’s schedule Undo and Redo history.
- Leaving the company closes its stream. View as member and browsers without EventSource use periodic revalidation. A person can have 10 live streams; opening another closes their oldest. The server holds 500 in total and refuses more with a 503. A failed data read follows [planning read recovery](../navigation/US-NAV-04-persist-error-banner.md).

## User flow

```mermaid
flowchart TD
  open["Open company planning"] --> live{"Live events available?"}
  live -->|Yes| change["A teammate saves a change"]
  change --> ready{"Is planning ready?"}
  ready -->|Still loading or saving| wait["Wait for the current operation to settle"]
  wait --> ready
  ready -->|Ready and behind| refresh["Refresh the displayed schedule"]
  ready -->|Already current| stay["Keep the current view"]
  live -->|No| periodic["Check periodically for changes"]
  periodic --> refresh
  refresh -->|Read fails| recovery["Follow planning read recovery"]
  refresh -->|Newer data read| updated["See the updated schedule and cleared schedule history"]
```
