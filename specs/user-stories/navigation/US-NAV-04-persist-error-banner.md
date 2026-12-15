# US-NAV-04 — See planning read and save failures

As a company member, I want failed or uncertain server operations shown clearly so that I can make an informed recovery decision.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Company shell → planning alert after a planning read or write

**Documentation:** [Recover from a planning error](../../docs/using/read-the-schedule.md#recover-from-a-planning-error)

**Source:** [AppShell.tsx](../../../apps/frontend/src/components/AppShell.tsx); [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts)

## Acceptance criteria

- A failed planning read ordinarily shows **The schedule couldn’t be loaded from the server. Reload to try again.** A 403 from either a read or a write currently shows **That schedule change was refused, so it wasn’t saved.** Previously loaded rows can remain visible.
- A lost or invalid receipt can leave the outcome unknown. Without a current read error, the banner asks you to check the change before trying again. Planning refreshes without resending the change. A stale revision or ordinary 409 also triggers a refresh. It can restore canonical rows and write readiness without a visible refusal. The history toolbar and keyboard handlers suppress their own toast for stale revisions, 409 and 403. Other callers can report their own error.
- An acknowledged change may already appear even if the next planning read fails and further edits remain blocked. A successful read restores write readiness for eligible writers even when the unconfirmed notice remains. A later qualifying session check can retry planning; the banner itself has no Retry control.

## User flow

```mermaid
flowchart TD
  READ["Company planning read fails"] --> BANNER["Shell shows unavailable or refusal message. Planning writes stay blocked"]
  WRITE["Submit a planning change"] --> RESULT{"Write result"}
  RESULT -->|Conflict or stale revision| REFRESH["Schedule refreshes, possibly without a visible refusal"]
  REFRESH -->|Read succeeds| READY
  REFRESH -->|Read fails| BANNER
  RESULT -->|403| REFUSED["Shell shows That schedule change was refused, so it wasn’t saved"]
  RESULT -->|Other surfaced refusal| CALLER["The action can show an error notice"]
  RESULT -->|Outcome uncertain| UNKNOWN["Check current planning data before trying again"]
  RESULT -->|Acknowledged, required fallback read fails| BANNER
  UNKNOWN -->|Read still failing| BANNER
  BANNER -->|Reload or a later qualifying check succeeds| READY["Current data and eligible write controls return"]
  UNKNOWN -->|Read succeeds| READY
  READY -->|Unconfirmed notice remains| VERIFY["Verify the earlier change in the current data"]
```

## Code flow

```mermaid
flowchart TD
  READ["Planning cache refresh observes read failure"] --> AUTH{"Scope lost?"}
  AUTH -->|401| LOSE["loseScope clears planning context and signals auth loss"]
  AUTH -->|Other current failure| PHASE["Record failed phase or writing.readError"]
  SEND["Planning cache settles a write"] --> RESULT{"Write result"}
  RESULT -->|401| LOSE
  RESULT -->|Stale revision or ordinary 409| CONFLICT["markRefused then refresh can clear the refused last-write"]
  CONFLICT -->|Canonical read succeeds| READY
  CONFLICT -->|Canonical read fails| PHASE
  RESULT -->|Other definite refusal| REFUSE["markRefused. Refused history steps refresh"]
  RESULT -->|Lost or invalid receipt, reused identity| UNKNOWN["settleUnconfirmed resets history and reads without replay"]
  RESULT -->|Valid receipt| ACK{"Current contiguous receipt has history, no company upsert and current company date?"}
  ACK -->|Yes| FAST["Apply rows and history; abort older read; ready without another read"]
  FAST --> READY["Planning is ready"]
  ACK -->|No| FALLBACK["Apply rows only on matching base; refresh planning"]
  FALLBACK -->|Read fails| PHASE
  FALLBACK -->|Read succeeds| READY
  REFUSE --> NOTICE{"readPlanningProblem classifies recorded read error or lastWrite"}
  UNKNOWN --> NOTICE
  PHASE --> NOTICE
  READY --> NOTICE
  NOTICE -->|403 from either operation| REFUSED["GatedMain renders change-refused Alert"]
  NOTICE -->|Other failed read| UNAVAILABLE["GatedMain renders unavailable Alert"]
  NOTICE -->|Unconfirmed and no current error| CHECK["GatedMain renders check-your-change Alert"]
  NOTICE -->|None| NONE["No planning Alert. Caller can show other errors"]
```

See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for the separate cache readiness and receipt outcomes.

**Code references:** [Refresh failure and 401 scope loss](../../../apps/frontend/src/data/planning/planningCache.ts#L304) · [acceptReceipt reconciliation](../../../apps/frontend/src/data/planning/planningCache.ts#L468) · [settleFailure](../../../apps/frontend/src/data/planning/planningCache.ts#L543) · [isShownByPlanningState](../../../apps/frontend/src/data/planning/planningNotices.ts#L4) · [planningNotices.ts:30](../../../apps/frontend/src/data/planning/planningNotices.ts#L30) · [planningReadiness.ts:5](../../../apps/frontend/src/data/planning/planningReadiness.ts#L5) · [AppShell.tsx:161](../../../apps/frontend/src/components/AppShell.tsx#L161)
