---
title: Monitoring
description: Monitor liveness, database readiness, backup results and privacy-safe application logs.
---

Probe the application through the same trusted proxy that serves users. Use the two dedicated
health endpoints for process supervision:

| Endpoint | Meaning |
| --- | --- |
| `GET /health/live` | The process can answer HTTP. It does not use the database, so it says nothing about the database or backups. |
| `GET /health/ready` | The service can use its database: a query succeeds and the migration check recorded at boot passed. Anything else answers HTTP 503. Send traffic only after this answers HTTP 200. |

Neither endpoint reports [backup health](#database-and-backups).

Keep health checks free of credentials and do not expose diagnostic internals publicly. Both
endpoints ignore any session cookie and never set one. Readiness does not inspect the live table
schema or rerun the migration check. A prepared database with no company yet is ready. Complete
setup and verify an actual read and write before handover.

In production the service refuses to start, and neither endpoint answers, until
`node ace.js app:upgrade` has recorded every migration in the release. The service never migrates
the database itself.

## Database and backups

Investigate readiness failures before restarting repeatedly. If the service stops at startup with
`The database is not ready to serve`, check that `CAPACITYLENS_DB` names the intended database
before running `node ace.js app:upgrade` on it: a mistyped path looks like a new, empty database.
Check also that the parent directory exists and is writable by the service user.

Check backup success independently: inspect the service logs for failed backups or retention
errors, free disk space and directory permissions, then confirm a recent completed backup in
`CAPACITYLENS_BACKUP_DIR`. Backups run at startup and every 24 hours while the service runs.
Readiness has no backup health latch; a healthy response does not prove recovery is available.
The Diagnostics support report names the last applied migration and the newest completed backup
manifest creation time when a READY bundle is available. Confirm backup integrity separately before recovery.

To create a manual backup, use
[the service-user command in Backups and restore](/self-hosting/backups-and-restore#scheduled-and-manual-bundles)
with the application's build directory and environment file.

## Logs and operational limits

Use the service manager's journal or log destination. For systemd:

```bash
journalctl -u capacitylens --since "30 min ago"
```

Routine request-completion and sign-in outcome logs are off unless `CAPACITYLENS_LOG=1`.
Authentication records use the event `auth.sign_in` and an outcome of `success`, `failure` or
`throttled`; their `request_id` is shared with the HTTP completion record. They contain no email,
address, client IP, user-agent, password, session or bearer value. CapacityLens generates the
`request_id` for every request that reaches the application, returns it in the `X-Request-Id`
response header and ignores any `X-Request-Id` a client or proxy sends. A request with a malformed
URL is refused with 400 before that point and has no `request_id`. For example, filter
the systemd journal with `journalctl -u capacitylens --since "30 min ago" | grep 'auth.sign_in'`.
Unexpected failures remain visible, with private messages and request/response payloads redacted.
Do not enable verbose request-body logging in a proxy or collect invitation, sign-in or
password-reset links.

HTTP 429 responses include `Retry-After` and the `X-RateLimit-Limit`, `X-RateLimit-Remaining` and
`X-RateLimit-Reset` headers. These headers and the server-generated `X-Request-Id` are exposed to
cross-origin browsers. A signed-in user's ordinary API and heavy-route budgets follow that user
across addresses. Signed-out requests use the trusted client address. See
[Configuration](/self-hosting/configuration#network-and-logging) for the heavy-route budget.

Authentication and request-work safeguards are process-wide, not per-company reservations.
Authentication is identity-global before company selection. Use edge/global quotas or separate
CapacityLens instances when installations require resource isolation; one shared instance does not
provide per-company resource reservations.

For incidents, use [Incident response](/self-hosting/incidents). For public proxy requirements, see
[TLS and networking](/self-hosting/tls-and-networking).
