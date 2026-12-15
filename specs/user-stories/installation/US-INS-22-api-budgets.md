# US-INS-22 — Configure API request limits and interpret refusals

As a hosting operator, I want to understand which request budget was exhausted so that I can advise a caller when to retry and review the installation's limits.

**Status:** Operator
**Access:** Hosting operator with access to the service environment and response headers.
**Entry:** CAPACITYLENS_RATE_LIMIT → restart the service → check API response headers
**Documentation:** [Network and logging](../../docs/self-hosting/configuration.md#network-and-logging) · [Monitoring](../../docs/self-hosting/monitoring.md#logs-and-operational-limits)
**Source:** [API limiters](../../../apps/backend/start/limiter.ts) · [Budget calculations](../../../apps/backend/app/services/auth/request_limit.ts)
**Coverage:** [API limit tests](../../../apps/backend/tests/functional/auth/native_auth_limits.spec.ts)

## Acceptance criteria

- **CAPACITYLENS_RATE_LIMIT** is an optional whole number of requests per minute. Production defaults to 300 and accepts 1–1,000,000. Correct invalid production values before restarting. Outside production the default is 0, which disables both API budgets.
- Signed-in requests count against the real user across addresses, including in **View as member**. Signed-out requests share a budget by [client address](US-INS-20-configure-trusted-proxy.md).
- Import preview and apply, export, anonymisation and example data share a separate budget. Divide the ordinary limit by 15, round down and restrict the result to 1–20 when enabled. The production default allows 20 such requests per minute. Health probes use neither budget.
- Check **X-RateLimit-Limit** and **X-RateLimit-Remaining** on counted responses. For a budget refusal, expect HTTP 429 and `E_TOO_MANY_REQUESTS`. Use **Retry-After** and **X-RateLimit-Reset** to decide when to retry. An ordinary API request can still succeed while the separate budget is exhausted.

## User flow

```mermaid
flowchart TD
  set["Choose a limit or keep the default and restart"] -->|Invalid production setting| fix["Correct the setting and restart"]
  fix --> set
  set -->|Service ready| check["Identify the operation and the user or client address"]
  check --> inspect["Read the applicable limit and remaining count"]
  inspect -->|Budget exhausted| wait["Check the reset and wait before retrying"]
  wait --> check
  inspect -->|Other failure| trace["Investigate the response using its request ID"]
  inspect -->|Within budget| done["Continue using the service"]
```

## Code flow

```mermaid
flowchart TD
  boot["start/env validates production settings"] -->|Invalid| stop["Stop startup"]
  boot -->|Valid| routes{"Which route reaches the limiter?"}
  routes -->|Health| bypass["HealthChecksController runs outside both limits"]
  routes -->|Ordinary API| normal["throttle reads readApiLimit"]
  routes -->|Import, export, anonymisation or example data| heavy["heavyThrottle reads readHeavyApiLimit"]
  normal --> enabled{"Budget enabled?"}
  heavy --> enabled
  enabled -->|No| off["limiter.noLimit passes through"]
  enabled -->|Yes| key["buildThrottle calls resolveLimiterKey"]
  key -->|Raw web user| user["requestActorKey hashes the signed-in user ID"]
  key -->|Signed out| addr["requestClientKey hashes request.ip"]
  user --> count["Apply the route budget for one minute"]
  addr --> count
  count -->|Allowed| next["Continue through remaining route checks"]
  count -->|Exceeded| refuse["Return 429 with retry and limit headers"]
```

**Code references:** [Environment](../../../apps/backend/start/env.ts) · [Limiters](../../../apps/backend/start/limiter.ts) · [Calculation and keys](../../../apps/backend/app/services/auth/request_limit.ts) · [Planning](../../../apps/backend/start/routes/planning.ts) · [Import](../../../apps/backend/start/routes/import.ts) · [Export](../../../apps/backend/start/routes/export.ts) · [Anonymisation](../../../apps/backend/start/routes/anonymise.ts) · [Example data](../../../apps/backend/start/routes/example_data.ts) · [Health](../../../apps/backend/start/routes/health.ts) · [Exposed headers](../../../apps/backend/config/cors.ts)
