# US-NAV-04 — See planning read and save failures

As a company member, I want failed or uncertain server operations shown clearly so that I can make an informed recovery decision.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Company shell → planning alert after a planning read or write

**Documentation:** [Recover from a planning error](../../docs/using/read-the-schedule.md#recover-from-a-planning-error)

**Source:** [AppShell.tsx](../../../apps/frontend/src/components/AppShell.tsx); [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts)

## Acceptance criteria

- A failed planning read ordinarily shows **The schedule couldn’t be loaded from the server. Reload to try again.** A 403 from either a read or a write currently shows **That schedule change was refused, so it wasn’t saved.** Previously loaded rows can remain visible.
- A lost or invalid receipt can leave the outcome unknown. Without a current read error, the banner asks you to check the change before trying again. Planning refreshes without resending the change. A stale revision also triggers a refresh. It can restore canonical rows and write readiness without a visible refusal. The history toolbar and keyboard handlers suppress their own toast for stale revisions and 403. Other callers can report their own error.
- An acknowledged change may already appear even if the next planning read fails and further edits remain blocked. A successful read restores write readiness for eligible writers even when the unconfirmed notice remains. A later qualifying session check can retry planning; the banner itself has no Retry control.

## User flow

```mermaid
flowchart TD
  READ["Company planning read fails"] --> BANNER["Shell shows unavailable or refusal message. Planning writes stay blocked"]
  WRITE["Submit a planning change"] --> RESULT{"Write result"}
  RESULT -->|Stale revision| REFRESH["Schedule refreshes, possibly without a visible refusal"]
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
