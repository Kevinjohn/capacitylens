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
- Leaving the company closes its stream. View as member and browsers without EventSource use periodic revalidation. A failed data read follows [planning read recovery](../navigation/US-NAV-04-persist-error-banner.md).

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

## Code flow

```mermaid
flowchart TD
  mount["PlanningRefreshLifecycle starts subscribePlanningEvents"] --> stream{"Matching active company context with EventSource and inactive masquerade?"}
  stream -->|No or context departs| close["Close the active stream; session revalidation remains available"]
  stream -->|Yes| open["Connect to company planning events"]
  open --> authorize["PlanningEventsController.show checks planning read access and subscribes before reading the initial revision"]
  authorize -->|Access refused or stream limit| refusal["Return refusal or service unavailable; no stream data"]
  authorize -->|Allowed| initial["Emit initial revision and buffered newer events"]
  commit["PlanningRevisionService registers publication on transaction commit"] --> publish["PlanningEventsService publishes the company revision"]
  publish --> event["Client parses revision and keeps highest announced value"]
  initial --> event
  event -->|Busy| defer["Wait for ready store update"]
  defer --> event
  event -->|Already current or attempted this revision| skip["No additional refresh"]
  event -->|Ready and behind| read["refreshPlanning requests a quiet fresh read"]
  read -->|Accepted remote advance| clear["acceptRead triggers local history clear"]
  read -->|Failed| recovery["Hand off to planning read recovery"]
```

**Code references:** [planningRefresh.ts](../../../apps/frontend/src/store/planningRefresh.ts) · [planningEvents.ts](../../../apps/frontend/src/data/planning/planningEvents.ts) · [PlanningEventsController.show](../../../apps/backend/app/controllers/planning_events_controller.ts) · [PlanningRevisionService](../../../apps/backend/app/services/planning_revision_service.ts) · [PlanningEventsService](../../../apps/backend/app/services/planning/planning_events_service.ts) · [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts) · [planningSessionSlice.ts](../../../apps/frontend/src/store/slices/planningSessionSlice.ts) · [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx)
