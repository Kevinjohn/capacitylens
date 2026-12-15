# US-INS-21 — Trace a reported request in service logs

As a hosting operator, I want to match a reported response to its server log entries so that I can investigate a failure without collecting private request data.

**Status:** Operator
**Access:** Hosting operator with access to the response identifier and service logs.
**Entry:** Response headers → X-Request-Id → service journal
**Documentation:** [Logs and operational limits](../../docs/self-hosting/monitoring.md#logs-and-operational-limits)
**Source:** [Request logging](../../../apps/backend/app/middleware/request_logging_middleware.ts)
**Coverage:** [Request logging tests](../../../apps/backend/tests/functional/logging.spec.ts) · [Sign-in events](../../../apps/backend/tests/functional/authentication_events.spec.ts)

## Acceptance criteria

- Record the response's **X-Request-Id** and approximate time. The server generates its own ID even when routine logging is off. A malformed URL rejected before the request reaches the application can have no ID.
- **CAPACITYLENS_LOG** is optional. Leave it unset or set it to `0` to omit routine completion and sign-in events. Set it to `1` and restart to enable them for subsequent requests. Unexpected failures can still produce an `http.request.error` record with routine logging off.
- Match `request_id` to `http.request.completed` for the method, route pattern, status and outcome. A planning mutation can also name its operation. Where password sign-in records an outcome, look for `auth.sign_in` with the same ID and **success**, **failure** or **throttled**.
- A missing log line does not tell you whether a write succeeded. Check the service log settings and verify the resulting state before repeating an action. Keep request bodies and sign-in details out of support reports.

## User flow

```mermaid
flowchart TD
  report["Inspect the reported response"] --> id{"Request ID available?"}
  id -->|No| time["Use the time and service logs to investigate"]
  id -->|Yes| match["Find the ID in the journal"]
  match -->|Found| read["Check status, operation and any sign-in outcome"]
  match -->|Missing| config["Check logging settings for future reports"]
  config --> verify["Verify the result before repeating a change"]
  time --> verify
  read --> verify
```

## Code flow

```mermaid
flowchart TD
  start["Server receives request"] -->|Malformed URL rejected before middleware| early["400 without application request ID"]
  start -->|Reaches middleware| id["RequestLoggingMiddleware.handle calls request.id for X-Request-Id"]
  id --> next["Run downstream middleware and matched handler"]
  next -->|Password sign-in with a recorded outcome and logging on| auth["PasswordSignInService logs auth.sign_in"]
  next -->|Reportable exception| error["HttpExceptionHandler.report attempts http.request.error independently of routine logging"]
  error -->|Report fails| safe["Attempt http.request.report_failed without preventing the response"]
  next -->|On completion, including failures| finish{"Routine logging enabled at completion?"}
  auth --> finish
  finish -->|No| skip["Skip routine completion log"]
  finish -->|Yes| log["Log http.request.completed with request context and response status"]
  log -->|Logger throws| fallback["Attempt bounded fallback logging without changing the result"]
```

**Code references:** [Exception reporting](../../../apps/backend/app/exceptions/handler.ts#L268) · [HTTP configuration](../../../apps/backend/config/app.ts) · [Server stack](../../../apps/backend/start/kernel.ts) · [Logging switch](../../../apps/backend/config/capacitylens.ts) · [RequestLoggingMiddleware](../../../apps/backend/app/middleware/request_logging_middleware.ts) · [PasswordSignInService](../../../apps/backend/app/services/auth/password_sign_in_service.ts) · [Response headers](../../../apps/backend/config/cors.ts)
