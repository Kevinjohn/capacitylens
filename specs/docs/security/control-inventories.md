---
title: Security control inventories
description: Entry points, sensitive-data classes, cryptographic controls, service limits and audit events — reviewed 2026-10-26.
---

# Security control inventories

Baseline review: 2026-10-26. The deployment and release entries distinguish the published archive
from the current repository. These inventories support ASVS architecture requirements.
Operators still need deployment-specific data classification, a key inventory and a log-retention
policy.

## Entry points and untrusted input

| Input | Format and limit | Trusted enforcement | Security treatment |
| --- | --- | --- | --- |
| Company API route, body, query and path | JSON requests up to the configured 5 MB limit (20 MB on the import routes); compiled Vine schemas | AdonisJS and shared domain | Authenticated operation; server membership/action checks, validated fields and relational checks; unknown Vine object properties are stripped |
| Whole-company import | Full beta version 2 JSON request, subject to the configured 20 MB limit of the import preview and import routes; password confirmation binds the previewed revision and document digest, not the document | Owner-only API and SQLite | Validate source rows against the exported company before rebinding to the destination; retain destination identity, company ID, memberships, admission records and sessions; check references and replace atomically |
| Password creation, change and reset | 8–128 Unicode code points | Account Kit with application auth routes | Password length validation; offline screening against Account Kit's bundled common-password list (13,000 entries of 8 or more code points), the account's email address and local part, and the product name; no breached-password lookup. |
| Sign-in credentials | Email and password in bounded JSON | Account Kit with application auth routes | Generic invalid-credential response and authentication throttling |
| Invitation, address-confirmation and reset proofs | Browser links use a URL fragment. The API accepts each proof in a bounded JSON body. Invitation links last 7 days, confirmation and reset links 1 hour. | Account Kit plus application routes and admission rules | One-time proofs are stored as SHA-256 digests. Address confirmation and admission are checked before product access. |
| Password confirmation request | Password plus bounded action/intent payload | `@kevinjohn/adonisjs-confirm-action-with-password` and host `authorizePasswordConfirmation` in `app/services/auth/password_confirmation_service.ts`, which `config/password_confirmations.ts` hands to the package | Owner authorization is checked in the current Kit transaction; the five-minute confirmation binds user, session, credential revision, company, action and intent and is consumed with the mutation |
| Operator commands | Shell arguments and current SQLite state | Registered Account Kit/operator commands (excluding `account-kit:reset-link`) | Bootstrap issues the first invitation; `owner:reset-password` requires a stopped server and eligible sole Owner and writes an audit row before displaying its link |
| CORS, origin and forwarding headers | HTTP headers | Root middleware and configured proxy trust | Exact origin allow-list, unsafe cross-site refusal and configured trusted-proxy handling; cross-origin browsers can read `X-Request-Id`, `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` and the audit-warning header |
| Environment and numeric settings | Process environment | Startup parsers and production refusals in `start/env.ts` | Bounded integers, explicit boolean grammar and production guards |

There is no runtime XML, LDAP, XPath, GraphQL, WebSocket, WYSIWYG, LaTeX, archive, image,
arbitrary file-upload, CSV/spreadsheet, template, shell-command, JNDI, memcache, WebRTC or media
processing entry point.

## Sensitive data and retention

| Class | Examples | Storage/transport | Retention and disclosure |
| --- | --- | --- | --- |
| Authentication secrets | Password verifier, session id, reset/invitation/action-link tokens | SQLite and session cookie; emailed links through configured SMTP | Session registry expires after 14 days without use and 90 days after sign-in; link lifetimes are defined above; raw credentials and bearer values are not written to application logs |
| Identity and admission data | Name, email, memberships, invitation evidence, approval decisions and last sign-in confirmation | SQLite over the configured connection | Retained while needed for account access; identity/account removal follows the account deletion policy |
| Company confidential data | Schedule, notes and real private client/project names | SQLite, backups and role-filtered API | Operator controls database, exports, backups and retention |
| Audit metadata | Timestamp, actor, company, action, entity, id and changed field names | Transactional `audit_entries` rows in SQLite | Values and credentials are not included; the server deletes entries 365 days after they are written (hourly pass); backup retention is operator-controlled |
| Planning-mutation markers | Company, actor, mutation id, revision and restoration group id of each committed planning write | `planning_mutations` rows in SQLite, written in the commit's transaction | The server deletes a marker 30 days after its commit (hourly pass), but not while the restoration group it created can still be restored; backup retention is operator-controlled |
| Session metadata | User, session registry handle, user-agent label (up to 200 characters), expiry and last-seen time | Kit session registry and application session store in SQLite | 14-day idle expiry and 90-day absolute expiry; no concurrent-session cap or product session list; an Owner or Admin can sign a member they manage out everywhere from Team & access |
| Device preference | Theme, zoom and similar settings | Browser `localStorage` | Device-local and outside company export |

Every `/api/*` response receives `Cache-Control: no-store` and `Pragma: no-cache`. The SPA contains
no advertising, analytics or crash-reporting integration. SMTP is the only default outbound
application service. Its configured connection requires TLS and certificate verification, with
5-second connection and greeting timeouts and a 10-second socket timeout. Authentication mail
contains a one-time bearer link whose secret is in the `#token=` fragment, which never reaches the
proxy or application; operators should prevent SMTP and mailbox logs from retaining the whole link.

## Cryptographic inventory

| Purpose | Primitive/library | Key/material | Lifecycle and migration |
| --- | --- | --- | --- |
| Password storage | Node scrypt, `N=2^14`, `r=8`, `p=5`; 16-byte salt and 64-byte derived result | Password-derived; random salt | New and password-replacement hashes meet the OWASP Password Storage Cheat Sheet minimum profile for the 16 MiB memory target. Legacy hashes remain verifiable and AdonisJS detects their older profile with `needsReHash`, but Account Kit sign-in only verifies hashes and does not automatically rehash them; they remain unchanged until password replacement |
| Password verifier comparison | AdonisJS scrypt hasher | Stored and derived verifier | Uses framework verification; test coverage is in Account Kit password-flow tests |
| Invitation and reset lookup | Account Kit SHA-256 token digest | Random one-time token shown to the recipient | Expiring, single-use rows are removed or invalidated by the Kit flow |
| Session registry handle | Account Kit random token and SHA-256 digest | Raw token remains in the server session; registry stores the digest | Database-backed session with sliding idle expiry; no maximum simultaneous-session count is configured |
| Password confirmation intent | SHA-256 over canonical action, company and intent; 128-bit random confirmation id | No raw import document is stored in the confirmation | Five-minute, single-use, session- and company-bound confirmation; mutation and consume share a transaction |
| API rate-limit key | SHA-256 of `user:<user id>` for signed-in requests, otherwise SHA-256 of the trusted client IP | User-derived key for signed-in requests (including view-as), address-derived key for signed-out requests | Raw user identifiers and addresses are not stored as limiter keys; application configuration controls ordinary and heavy-route budgets |
| View as member context | Package-owned revision and random nonce | Identity-wide context checked on covered mutations, including idle-mode writes | Idle control rows remain to reject stale contexts; active modes expire after 15 minutes |
| Account-operation payload | Package-owned SHA-256 over plain-JSON company and payload; command/idempotency UUIDs scoped per operation and actor | Payload hash and operation context | Replay/identity handles only; raw credentials are not stored as operation results |
| Import impact fingerprint | SHA-256 of canonical full export rows | Current company data fingerprint | Compares previewed content with current rows; stale-preview rejection separately compares the planning revision and requires a new preview |
| Record identifiers | CSPRNG UUIDs | Identifier, not a secret | Used for users, restoration groups and account operation records |
| Encryption configuration | AdonisJS AES-256-GCM encryptor declaration | `APP_KEY` | The application configures the key, but this inventory does not establish which stored application data uses the encryptor; the session cookie flags are configured separately |
| Account Kit limiter | HMAC-keyed limiter with `APP_KEY` | `APP_KEY` | Keeps rate-limit keys scoped to the application secret |
| Internal proxy-to-API transport | HTTP on a private hop in the current repository | Loopback for a same-machine proxy, a private network for a separate proxy trusted by address, or the private network for Compose | Restrict the API listener to the trusted proxy; the hop is unencrypted, so a separate proxy needs a private network. The archive-era per-install TLS identity is historical deployment evidence. |
| Public TLS | TLS proxy and Node trust store | Public certificate and chain | Operator-managed certificate lifecycle |

Runtime `node:crypto` importers are accounted for here: `apps/backend/app/models/user.ts` creates
UUID identifiers; `account_operation_service.ts` creates command ids; `@kevinjohn/adonisjs-request-deduplication` owns payload hashes and receipts;
`@kevinjohn/adonisjs-confirm-action-with-password` creates 128-bit random confirmation ids and intent hashes; `auth/request_limit.ts` hashes client
IP and user-identifier limiter keys; `company_import_service.ts` hashes import snapshots; and
`planning/restoration_service.ts` creates restoration-group UUIDs. The browser uses Web Crypto
for UUIDs and a command digest. Build scripts use SHA-256 for file integrity; end-to-end test
tooling uses UUIDs. These are identifiers or integrity/limiter hashes, not password or bearer-token
storage.

The cryptographic inventory is reviewed by hand; no gate discovers implementation paths. Review it
after cryptographic changes. `APP_KEY` configures the application AES-256-GCM encryptor and Account Kit limiter secret; current application call sites for encrypted stored data are not established.
Operators maintain their deployment key/certificate inventory, rotation
policy and backup-encryption controls.

## Service connection and work limits

| Service/resource | Maximum | Limit behaviour and recovery |
| --- | ---: | --- |
| API accepted sockets | 512 per process | New sockets are refused; proxy surfaces upstream failure |
| API request/incomplete connection | 30 seconds for request reception and socket inactivity | These are HTTP receive/inactivity timeouts, not handler or database execution deadlines; clients and proxies should bound retries and upstream waits |
| SQLite | One synchronous connection per process and database file | Pool acquisition waits up to five seconds; SQLite lock waits up to one second before surfacing failure; these are separate limits, not an aggregate operation deadline; do not spawn another writer |
| Production API requests | 300 per minute per signed-in user or signed-out client address by default; heavy routes use 20 per minute by default | `CAPACITYLENS_RATE_LIMIT` sets the ordinary one-minute budget (default 300); the heavy-route budget is `floor(configured / 15)`, from 1 to 20 per minute. Production startup rejects invalid or zero values; retain edge controls for deployment protection |
| Failed password confirmation checks | 5 failures per minute per account, then a 20-minute block | The confirm-action-with-password package reserves each attempt before hashing through the app database limiter; success resets only that account; sign-in has separate Account Kit throttles |
| Account Kit sign-in throttle | 10 requests/minute per client; 5/minute per identity with a 20-minute block | Defaults in the pinned Account Kit release; application configuration changes only test throttling |
| Import preparation | Atomic database operation; framework request-size limit | Invalid imports fail without replacing stored data |
| Batch mutation | Framework parser limits | One SQLite transaction; authorisation/validation per operation; a stale conflict rolls the batch back |
| Backup operation | One in flight | Scheduler skips overlap; shutdown waits before closing SQLite |

## Security and audit event inventory

| Layer | Events | Format/destination | Sensitive-data rule |
| --- | --- | --- | --- |
| API request log | Event, method, route, status, outcome and `request_id` when request logging is enabled; no latency is recorded | Pino JSON stdout; the server-generated `X-Request-Id` response header is present even when logging is disabled | No request/response bodies, cookie or authorization values; the route pattern is logged, never the request path |
| Application audit | Actor, company, action, entity, id and changed field names | Transactional SQLite `audit_entries` table | No entity values, passwords or bearer tokens |
| Member-view lifecycle | Actor, target, revision, time, outcome and transition kind | Package-owned SQLite control/event tables, included in database backups | Historical product audit remains; new events omit company and legacy end classifications; excluded from scheduling exports |
| Authentication events | When `CAPACITYLENS_LOG=1`, password sign-in success, credential failure and throttling are structured `auth.sign_in` events with outcome and `request_id` | Pino JSON stdout, correlated with the HTTP completion record | Events omit email, IP, user-agent, password, session and bearer values; log access and retention remain operator responsibilities |
| Proxy/platform | TLS/access/container/collector events | Deployment-defined systems | Operator classifies, redacts, restricts, retains and correlates in UTC |

Production configuration requires application audit to remain enabled. Authentication outcomes
use the opt-in application log stream, not transactional audit rows. The operator must document
access, retention, time synchronisation, alerting and any external log collection.

## Third parties and build inputs

- Runtime includes Node.js 24, AdonisJS, Account Kit (pinned GitHub release), React/UI packages, SQLite
  in Node and configured SMTP. Account Kit is pinned by lockfile integrity and is outside
  Dependabot's direct package release tracking.
- Build/test inputs include pnpm registry packages, GitHub Actions, CodeQL, Playwright browsers,
  Vitest, ESLint, Gitleaks, Syft/Anchore, Trivy and OWASP ZAP.
- `pnpm-lock.yaml` pins the dependency graph. Reviewed overrides keep vulnerable transitive
  packages on compatible patched releases where needed. GitHub actions are full-commit pinned;
  Dependabot covers npm and Actions.
- pnpm lifecycle-script policy is fail closed; `allowBuilds` permits only reviewed install scripts.
- CI performs dependency review, production audit, secret scanning, CodeQL, source SBOM
  generation, vulnerability scanning and DAST. The current tag workflow builds and publishes the
  API and web images after validation and container checks. The published
  [v0.75.0-alpha.1 archive](https://github.com/Kevinjohn/capacitylens/releases/tag/v0.75.0-alpha.1)
  carried separate checksum, provenance and SPDX assets under its earlier workflow. The blocking DAST baseline scans
  the only supported posture, password sign-in, as the deployment guide configures it. The
  public-repository workflows run automatically on their documented events and remain manually
  runnable for deliberate reruns.
