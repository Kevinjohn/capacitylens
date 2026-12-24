# US-NAV-18 — Recover from an unmatched address

As a company member, I want an unmatched address to explain that the page was not found and offer a route back so that I can resume navigation.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer; sign-in wall still applies to protected routes.

**Entry:** Unmatched application page address → Page not found → Go to schedule.

**Documentation:** [FAQ](../../docs/using/faq.md)

**Source:** [router.tsx](../../../apps/frontend/src/router.tsx); [NotFound.tsx](../../../apps/frontend/src/components/common/NotFound.tsx)

## Acceptance criteria

- An unmatched application route renders **Page not found** (“That page does not exist or may have moved.”) with a **Go to schedule** link. Missing assets and API paths use HTTP errors. The SPA fallback also treats a dot in the final trimmed segment as asset-like. Safe trailing-slash page requests redirect while preserving the original query. The fixed /invitation, /verify-email and /reset-password routes open their own link screens under the applicable access rules. Emailed links carry the proof in a URL fragment. Old URLs with a token in the path and nested lookalike paths follow ordinary sign-in or not-found handling. A fixed link route with a missing proof can still display that route’s own link error.

## User flow

```mermaid
flowchart TD
  URL["Open an unmatched application page address"] --> AUTH{"Session and access checks"}
  AUTH -->|Signed out or limited| GATE["Follow the sign-in or access screen"]
  AUTH -->|Check failed| RETRY["Select Try again to recheck the session"]
  RETRY --> AUTH
  AUTH -->|Allowed| MISS["Page not found appears"]
  MISS --> LINK["Select Go to schedule"]
  LINK --> LOAD["Company entry opens; Schedule waits for the current company date"]
```
