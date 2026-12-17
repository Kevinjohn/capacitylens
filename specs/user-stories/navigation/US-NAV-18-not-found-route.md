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

## Code flow

```mermaid
flowchart TD
  REQUEST["Unmatched request reaches backend route fallback"] --> GET{"Matched GET /api/v1 catch-all?"}
  GET -->|Yes| LIMITED{"Limited web_effective and throttle allow the request?"}
  LIMITED -->|Yes| API404["NotFoundController returns JSON 404"]
  LIMITED -->|No| SHORT["Return the access or throttle response"]
  GET -->|Unmatched GET reaches SPA fallback| PATH{"SpaFallbackController classifies path"}
  PATH -->|Other API path| JSON["Throw NotFoundException for JSON 404"]
  PATH -->|Asset path, dotted final trimmed segment or unsafe slash trim| HTTP["Plain HTTP 404"]
  PATH -->|Safe trailing slash| REDIRECT["301 to trimmed page with original query"]
  REDIRECT --> DISPATCH{"Route dispatch for trimmed URL"}
  DISPATCH -->|Matches backend route| KNOWN["Normal backend route handling"]
  DISPATCH -->|Still unmatched| REQUEST
  PATH -->|Page address| SPA["Serve index.html with no-store"]
  SPA --> AUTH{"AuthProvider Query session result"}
  AUTH -->|Checking| WAIT["AuthLoading"]
  AUTH -->|Session error| RETRY["AuthError offers Try again"]
  RETRY --> AUTH
  AUTH -->|Signed out on ordinary address| SIGN["SignInGate shows SignInScreen"]
  AUTH -->|Limited or setup required| GATE["Show applicable gate"]
  AUTH -->|Signed out on a fixed public path, or permitted reset or verification while signed in| MATCH["Mount RouterProvider for the link screen"]
  AUTH -->|Signed in on /invitation| INVITE["SignedInInvitationGate handles the link before the router"]
  AUTH -->|Admitted workspace access| ROUTE{"Router matches page?"}
  ROUTE -->|Known| MATCH
  ROUTE -->|Unknown| MISS["NotFound renders outside AppShell"]
  MISS --> LINK["Go to schedule navigates to /"]
  LINK --> LOAD["AppShell and CompanyDateRoute gate SchedulerView"]
```

See [Wait for the requested page](US-NAV-03-loading-gate.md#code-flow) for the company entry and date gates. [Emailed account links](../REFERENCE.md#emailed-account-links) maps each fixed route to its own form and recovery flow.

**Code references:** [spa_fallback_controller.ts:13](../../../apps/backend/app/controllers/spa_fallback_controller.ts#L13) · [not_found_controller.ts:4](../../../apps/backend/app/controllers/not_found_controller.ts#L4) · [authEntryRoute.ts:5](../../../apps/frontend/src/auth/authEntryRoute.ts#L5) · [routes.ts:34](../../../apps/backend/start/routes.ts#L34) · [main.tsx:30](../../../apps/frontend/src/main.tsx#L30) · [AuthProvider.tsx:350](../../../apps/frontend/src/auth/AuthProvider.tsx#L350) · [router.tsx:161](../../../apps/frontend/src/router.tsx#L161) · [router.tsx:200](../../../apps/frontend/src/router.tsx#L200) · [router.tsx:228](../../../apps/frontend/src/router.tsx#L228) · [NotFound.tsx:1](../../../apps/frontend/src/components/common/NotFound.tsx#L1)
