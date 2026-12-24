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
