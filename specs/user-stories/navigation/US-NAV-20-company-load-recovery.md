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
