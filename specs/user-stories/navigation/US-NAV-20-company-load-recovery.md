# US-NAV-20 — Recover when the active company fails to load

As a company member, I want to retry loading the active company so that I can continue if its planning data becomes available.

**Status:** Removed — the separate recovery screen for loading selected-company planning data was deleted. Current planning failures surface in the shell.

**Access:** Historical journey for company members.

**Entry:** None.

**Documentation:** [Recover from a planning error](../../docs/using/read-the-schedule.md#recover-from-a-planning-error)

**Source:** [router.tsx](../../../apps/frontend/src/router.tsx); [AppShell.tsx](../../../apps/frontend/src/components/AppShell.tsx); [planningNotices.ts](../../../apps/frontend/src/data/planning/planningNotices.ts)

## Acceptance criteria

- The removed screen had no reachable trigger. A selected-company planning failure uses the [planning alert](US-NAV-04-persist-error-banner.md). CompanyAccessRecovery still exists for [company-directory entry](US-NAV-03-loading-gate.md).

## User flow

Unavailable: the screen was removed.

```mermaid
flowchart TD
A["Dedicated selected-company planning recovery screen"] --> B["Unavailable"]
```

## Code flow

The dedicated company-load recovery screen was removed. See [US-NAV-04](US-NAV-04-persist-error-banner.md#code-flow) for the current notice paths.

```mermaid
flowchart TD
  read["Planning cache refresh receives a read failure"] --> scope{"Authentication scope lost?"}
  scope -->|401| clear["loseScope clears planning state"]
  scope -->|other current failure| problem["readPlanningProblem classifies the recorded error"]
  problem -->|403 read error| refused["GatedMain renders refusal Alert"]
  problem -->|other failed read| unavailable["GatedMain renders unavailable Alert"]
```

**Code references:** [planningCache.ts:305](../../../apps/frontend/src/data/planning/planningCache.ts#L305) · [planningNotices.ts:12](../../../apps/frontend/src/data/planning/planningNotices.ts#L12) · [AppShell.tsx:161](../../../apps/frontend/src/components/AppShell.tsx#L161) · [AppEntryGate.tsx:24](../../../apps/frontend/src/components/AppEntryGate.tsx#L24)
