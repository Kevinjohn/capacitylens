---
title: CapacityLens threat model
description: The security objectives, assets, actors, abuse cases and accepted risks that shape CapacityLens's design, reviewed 2026-10-26.
---

# CapacityLens threat model

Baseline version: 2026-09-23. Authentication posture reviewed: 2026-10-26, after the Account Kit
cutover in #1582. This update reconciles current controls; it is not a fresh review of the full
model. Review the model after changes to authentication, company separation, imports, browser storage,
deployment topology or external services.

## Security objectives

1. A user can read or change only companies, operations, records and protected fields allowed by
   their current server-side membership and role.
2. Passwords, session tokens and emailed bearer links are not disclosed or stored in recoverable
   form where a safer representation is available.
3. Company writes remain valid, atomic and attributable; startup refuses a database whose migration
   record lacks a migration the build ships.
4. Browser-delivered code cannot silently turn an authenticated browser into a cross-site write
   primitive, and sensitive API responses are not cached.
5. Operators can contain a compromised identity, restore authoritative data and investigate the
   application audit record without relying on the compromised host alone.

CapacityLens is not a safety-critical, payments, classified-data, real-time media or anonymous
public-upload system. Availability is important, but confidentiality and company integrity take
priority over keeping a misconfigured production process running.

## Assets and trust boundaries

| Asset | Primary protection | Boundary |
| --- | --- | --- |
| Company schedule and private client/project names | Server membership, action/field authorisation, SQLite constraints | Browser/API and company boundary |
| Identity, password verifier and admission state | Account Kit password flows, application admission rules and account database | Authentication/API and database boundary |
| Session and emailed action-link secrets | HttpOnly session cookie; high-entropy one-time links stored by digest and expired | Browser/API, SMTP and operator boundary |
| Owner/Admin view as member state | Package-owned identity-wide SQLite mode with fixed expiry; read projection only; server middleware refuses writes | Session, company and authorisation boundary |
| Database, WAL, audit rows and backups | File permissions, single-process SQLite ownership and operator-protected storage | Process/host boundary |
| Application keys and SMTP credentials | `APP_KEY` and mail settings supplied by the operator | Deployment secret store and process boundary |
| Build and release inputs | Lockfile, pinned workflow actions, dependency review, SBOM and scans | Contributor/CI/registry boundary |

The browser talks to the application over the configured public origin. Operators terminate public
TLS and protect the host, database and backups. SMTP is the only default outbound application
service; its configured connection requires TLS and certificate verification. Emailed action links
carry bearer values in the URL fragment, which browsers do not send to the proxy or application;
mail service and mailbox logs must still not record the links.

## Actors

- A Viewer, Editor, Admin or Owner acting maliciously within their legitimate company.
- An authenticated user attempting cross-company or higher-role access.
- An unauthenticated internet attacker, credential-guessing bot or cross-site origin.
- A person with access to a mailbox, forwarded invitation or compromised browser/device.
- A malicious or compromised dependency, build input or release credential.
- A self-hosting operator who makes an unsafe configuration choice or misuses operator access.
- A host-level attacker. In-process controls cannot fully contain host compromise; isolation,
  secret management and off-host backups/logs limit consequences.

## Abuse cases and controls

Test paths below are relative to `apps/backend/tests/functional/` unless the full path is shown.

| Threat | Main controls | Verification evidence |
| --- | --- | --- |
| Cross-company read/write or role escalation | Server membership and role checks on each operation; scoped rows carry `company_id`; protected fields are projected or preserved server-side | `membership/control_data_isolation.spec.ts`, `auth/native_authorization.spec.ts`, `privacy/restricted_replies.spec.ts` |
| Cross-site request or cached confidential response | Unsafe-origin and Fetch Metadata checks; same-origin policy; `/api/*` responses use `no-store` | `cors_origins.spec.ts`, `http_contract.spec.ts`, `http_parser_regressions.spec.ts` |
| Credential guessing or password reuse | Product password creation/change/reset enforce 8–128 Unicode code points; Account Kit rejects new passwords on its bundled common-password list or containing the account's email address or the product name; Account Kit throttles authentication; product API limits requests; there is no breached-password lookup or local MFA | `auth/native_auth_limits.spec.ts`, `auth/password_sessions.spec.ts`; no automated breached-password check |
| Password verifier cracking | New and password-replacement hashes use Node scrypt `N=2^14`, `r=8`, `p=5`, meeting the OWASP minimum for the 16 MiB memory target. Legacy hashes remain verifiable; AdonisJS detects their old profile with `needsReHash`, but Account Kit sign-in only verifies and does not automatically rehash them, so they remain unchanged until password replacement | `apps/backend/config/hash.ts`; `apps/backend/tests/unit/hash_configuration.spec.ts` |
| Stolen session or fixation | Secure, HttpOnly, SameSite session cookies; authentication regenerates the session; server-side session registry expires after 14 days without use and 90 days after sign-in; there is no concurrent-session cap; password change/reset revokes sessions; an Owner or Admin signs a member they manage out everywhere | `auth/password_sessions.spec.ts`, `membership/member_session_revocation.spec.ts` |
| View as member used to perform a write | Package admission captures the real actor and target; the product transaction rechecks the live Kit session and company permissions; middleware rejects writes and sensitive reads while active | `auth/masquerade.spec.ts` |
| Stolen Owner session used for a sensitive operation | Password confirmation is required for ownership transfer, import and anonymisation; confirmations are single-use, time-limited and bound to the user, Kit session, company, action and intent | `membership/ownership_transfer.spec.ts`, `import_apply.spec.ts`, `anonymise.spec.ts` |
| Forwarded or intercepted invitation link | Invitation expires after seven days; revoking/resending replaces it; preview does not spend it; acceptance confirms the address and still requires admission approval | `auth/invitations.spec.ts`, `auth/admission.spec.ts` |
| Unauthorised admission, invitation abuse or flooding | Product routes require a confirmed address and admission; invitation creation rechecks the inviter's authorization in the insert transaction; Kit throttles invitation creation and resend by actor and recipient; approvers can decide only for identities they may administer | `auth/admission.spec.ts`, `auth/invitations.spec.ts`, `auth/native_authorization.spec.ts` |
| Sign-in or password-confirmation flooding | Account Kit defaults to 10 requests/minute per client and 5/minute per identity with a 20-minute identity block; production API defaults to 300 requests/minute per signed-in user or signed-out client address, with import, export, anonymisation and example-data routes capped at 20/minute by default; the confirm-action-with-password package reserves password confirmations per account before hashing: five failures per minute, then a 20-minute block, shared across client addresses; sign-in uses Account Kit client/identity throttles | `apps/backend/config/account_kit.ts`, `apps/backend/config/password_confirmations.ts`, `auth/native_auth_limits.spec.ts`, `privacy/password_confirmation_adoption.spec.ts`, `request_limits.spec.ts` |
| First-identity race or open sign-up bypass | Before a company exists, setup is restricted to one operator-invited identity; the company creation path rechecks the sole-user condition under the transaction lock | `auth/first_company_setup.spec.ts` |
| Password reset operator misuse | `owner:reset-password` requires the server to be stopped, an eligible sole active Owner, and an audit record before displaying the link | `auth/recovery.spec.ts` |
| Operator-issued reset outside product recovery | The unaudited `account-kit:reset-link` command is excluded from the registered Account Kit commands. Operators use `owner:reset-password`, which requires a stopped server and eligible sole Owner and writes an audit row before showing the single-use link | `apps/backend/tests/unit/owner_reset_command.spec.ts`; `apps/backend/tests/functional/auth/recovery.spec.ts` |
| Injection, malformed writes or unsafe imports | Vine validation strips unknown fields; ordinary writes reject invalid input; import accepts only a full beta export, validates source rows before binding to the destination, preserves destination identity and access records, and replaces data atomically under current Owner authority | `http_parser_regressions.spec.ts`, `import_apply.spec.ts`, `planning/transactions.spec.ts` |
| Database corruption or partial write | Startup refuses a database that has not recorded every migration the build ships; backups must pass SQLite `quick_check` and `foreign_key_check`; write transactions, WAL and operator backups support recovery | `state/database_contract.spec.ts`, `transaction_faults.spec.ts`, `backup_diagnostics.spec.ts`; restore procedures are operator-run |
| Log leakage or uninvestigated authentication | With `CAPACITYLENS_LOG=1`, password sign-in success, credential failure and throttling produce bounded structured events correlated with request completion; bearer values are excluded | `authentication_events.spec.ts`, `logging.spec.ts`; other authorisation, password confirmation and validation refusals are not individually logged |
| Resource exhaustion | 512 accepted-socket ceiling, 30-second request-reception and socket-inactivity timeouts (not handler/database deadlines), separate password and request throttles, five-second pool acquisition and one-second SQLite busy timeout, and framework request-body limits | `request_limits.spec.ts`, `auth/native_auth_limits.spec.ts`, `backup_diagnostics.spec.ts`, `import_apply.spec.ts` |
| Supply-chain compromise | Lockfile-pinned dependencies, Dependabot, CodeQL, Gitleaks, SBOM, vulnerability scans, DAST and the tagged image smoke | Local gates and documented public/manual workflows |

## Residual and accepted risks

- Authentication is password-only. There is no local MFA, identity-provider sign-in, breached-password
  lookup or member session inventory. New passwords are screened offline only.
- Sessions use a 14-day sliding idle expiry and a 90-day absolute expiry, and have no configured
  maximum number of simultaneous sessions. Password changes and
  resets revoke sessions, and an Owner or Admin can sign a member they manage out everywhere.
- Account Kit's operator commands are registered alongside the product's stricter owner-recovery
  path. The host operator already has database authority; some Kit commands do not create product
  audit rows. Treat command access as privileged host access and retain shell audit evidence.
- Sign-in outcomes are not product audit rows. The opt-in application log records password sign-in
  success, credential failure and throttling separately from the request completion event.
- Invitation, password reset and address confirmation links put the bearer in a `#token=`
  fragment, which the browser never sends; the invitation page also removes it before preview.
  The APIs accept bearers only in request bodies.
  Proxy, SMTP and mailbox access remain operator-controlled boundaries.
- SMTP delivery, mailbox security and retention, public TLS, encrypted host volumes, secret-manager
  use, clock synchronisation, log retention and off-host collection require deployment evidence.
- The single-process SQLite service can still be denied service by sufficient network or
  company-valid load. Edge rate limiting, connection limits and resource monitoring remain operator
  controls.
- Host compromise is outside the containment boundary of application code. Protect the database,
  `APP_KEY`, mail credentials, backups and operator shell access accordingly.
