# Standing decisions

This is the short, present-tense record of the product rules the owner has set and the places the
backend deliberately differs from standard AdonisJS 7. How a behaviour works in detail belongs in
the code, user stories and tests, not here.

## Product

- CapacityLens is a week-granularity capacity overview for small agencies. Budgets, money,
  timesheets, hour-by-hour workflows and mobile scheduling are non-goals.
- “Utilisation” is the product term.
- Clients own projects; projects and internal work contain activities; allocations connect a
  resource to an activity over a date range.
- Activities are **Project-specific**, **Internal** or **All projects**. Only project-specific
  activities may reference a project or phase. An all-projects activity stays project-less, and
  only its allocations may optionally attribute a booking to a project.
- Resources are people, placeholders or external parties. External parties have no capacity and do
  not contribute to utilisation. Employment type is recorded for people without adding a visual
  badge to the schedule or roster.
- Personal time-off creation may repeat into independent dated whole-day records with no series
  field. Company closures are separate entities (never recurring, no resource reference, covering
  every person and placeholder, never external parties). Working patterns never move or filter
  time-off dates.
- A new setting needs a user who cannot proceed without it; prefer deriving a value from existing
  configuration. Inline **Add activity** and the **Task** field stay opt-in company settings, off
  by default, as deliberate friction against task tracking.
- English (`en`) is the only shipped locale today, and all UI copy flows through the shared
  `@capacitylens/i18n` message package, which is the single source of truth for shipped locales.
  `CAPACITYLENS_DEFAULT_LANGUAGE` names the installation's starting UI language (default `en`,
  refused at startup if unsupported), stamped onto the served HTML shell for first paint and
  delivered on `/api/v1/bootstrap` and `/api/v1/auth/me` so screens before a company exists render
  in it. Company setup offers the shipped languages preselected to that default, switches the setup
  screen immediately on change, and stores the choice on the company; stopped-server recovery
  stores the installation default. The Owner may change company `language` later in Settings after
  confirming their password, while `weekStartsOn` and `timezone` remain fixed after creation. Pre-company emails
  stay English until translated email templates exist, when they will follow
  `CAPACITYLENS_DEFAULT_LANGUAGE`.
- Management lists paginate at 25 rows per page with no page-size selector and deterministic domain
  ordering (no clickable column-sort headers). Lists outside the single-transaction planning slice
  are server-paginated and server-searched.
- Product orientation is non-blocking, reopenable from Help, and dismissed per signed-in person
  and company rather than stored in company export data.

## Scheduling invariants

- A day is over capacity only when allocated capacity is strictly greater than available capacity.
- A person's effective working week is the intersection of the company's global working days and
  their personal pattern; external parties use the company set verbatim. A company must keep at
  least one working day.
- Normal allocations do not consume days outside the effective working week. **Ignore working
  days** is the explicit exception and never bypasses time off.
- Company closures are literal inclusive whole-day spans with no working-week filtering or
  per-person exceptions; closures and personal time off overlap freely without merging or
  precedence.
- New allocations (create and duplicate) and reassignments without **Ignore working days** must
  start on an effective working day; other edits to existing allocations stay permissive, and later
  occurrences of a repeat batch warn rather than block.
- Changing global working days or narrowing a resource's availability leaves existing allocations
  in place and recalculates capacity, utilisation and over-capacity conflicts.
- Displayed utilisation covers the visible 1/2/4/6/8-week window (chosen from a **Weeks visible**
  dropdown, with no jump-to-date picker). The “overbooked in the next two weeks” signal always uses
  a fixed forward 14-day window from the server-supplied company today.

## Data and company separation

- Every server requires an authenticated, authorised company member — no anonymous persisted access
  and no silent browser-storage fallback. The development demo runs the full server on disposable
  SQLite storage per invocation.
- SQLite is the only supported database today (one process, one SQLite file, pool of one
  connection). PostgreSQL 16 is an optional future target requiring explicit owner approval before
  implementation; both engines must preserve identical application behaviour and integrity
  guarantees.
- An installation may serve one or more companies. First-company bootstrap creates the initial
  company when the database is empty; existing Owners can create additional companies through
  `POST /api/v1/companies`, and people with more than one active membership switch companies from
  the sidebar header (persisting the last-selected company in device `localStorage`). Company
  scoping, memberships, admission isolation and cross-company-safe internals stay enforced on the
  server. Database triggers reject cross-company references in the scheduling graph;
  member-to-resource links are checked transactionally.
- Planning reads return the access grant, integer company revision, company today and
  role-projected company slice from one transaction (returning no slice when `ifRevision` matches).
  Ordinary planning edits use a single mutation route (no per-entity CRUD routes) with per-row
  optimistic concurrency (`expectedUpdatedAt`, returning 409 `E_STALE_REVISION` on mismatch),
  client-minted mutation UUIDs for idempotency, and hard deletes that detach surviving children.
  Lost write replies prompt a refetch and never replay the write.
- Planning entities, companies and users use table-global primary keys. New rows get UUIDs
  (client-minted for planning rows), and planning create requests reject any other ID. Two kinds of
  row can hold another ID: the built-in Internal client is `internal:<company id>`, and JSON import
  keeps the bounded identifiers in the file. Create and import return one opaque conflict answer
  that reads the same whoever holds the ID. Empty optionals are
  `null` on the wire, in storage and in exports, never coerced from empty strings. Ordinary writes
  reject invalid input rather than repairing it; blind writes preserve hidden fields; unknown
  fields are stripped on ordinary routes and refused on identity, membership and import routes.
- Portable export is the only full-company replacement format. Exports are server-built and
  role-projected (full or redacted), never containing identity, session, membership or admission
  records. Full JSON import is Owner-only, atomic, non-undoable, rejects redacted or malformed
  exports, binds source rows to the destination company, preserves scheduling IDs and valid member
  links, and replaces supported company settings.
- Additive spreadsheet import adds people, clients and projects from bounded UTF-8 CSV or Excel
  (`.xlsx`) files without replacing or deleting existing records. It requires `planning:write`
  (Editor and up), runs a stateless server-side dry-run preview before committing against the
  previewed company revision, rejects spreadsheet formula prefixes and invalid rows atomically,
  skips duplicates by the name the importer sees (private code names for non-Owners, never hidden
  real names), uses `@kevinjohn/adonisjs-simple-spreadsheet` for CSV/`.xlsx` parsing with archive
  and XML limits, and uses `@kevinjohn/adonisjs-upload-guard` for post-auth, post-permission
  in-memory multipart `.xlsx` intake with global bodyparser multipart auto-processing kept disabled.
- Resource and catalogue lifecycle uses archive/restore (Editor and up). Resource anonymisation
  (Owner/Admin) irreversibly scrubs identifying details and dependent notes while keeping links.
  There is no company deletion, soft-delete or purge action.
- Company time zone and week start are fixed after company creation (except via full import);
  company `language` is Owner-only with password confirmation; company name, date format
  (company-wide, exported), colour mode and planning configuration are Editor-and-up settings.
  Colours come only from the preset palette.
- Client/project privacy is opt-in and Owner-managed: real names stay stored, only Owners receive
  them, and non-Owner writes preserve protected fields. The built-in Internal client is always
  public and active. Capacity Overview access is a visibility preference, not a confidentiality
  control.
- Online SQLite backups run at startup and on a schedule with count-based retention of verified
  bundles; pre-migration (`app:upgrade`) backups and reset archives stay outside scheduled
  retention. Startup and operator commands refuse a database with pending migrations.

## Browser data

- Scheduling records and identity snapshots are never persisted in the browser; only ordinary
  device preferences live in `localStorage`. There is no offline mode, and server failures stay
  visible and retryable.
- Each server dataset has one home: TanStack Query owns server reads, and the store owns the
  non-persisted planning slice and company directory. Live sync uses an SSE revision stream with a
  throttled `ifRevision` fallback; consecutive edits serialise through an in-memory sequential
  write queue with optimistic overlays and a lightweight in-memory schedule undo/redo stack.

## Accounts, admission and security

- Account Kit, Account Admission and Access Control own authentication, admission evaluation and
  scoped membership rules (detailed in
  [Account boundary architecture](./docs/decisions/account-boundary.md)). Password is the only
  sign-in method, and identities are never merged by email.
- Roles rank `viewer < editor < admin < owner`. Nobody manages their own membership, an Admin
  cannot manage, sign out or view-as the Owner. Ending a member's sign-ins, by signing them out or
  suspending them, needs that authority in every company they belong to. Each
  company has exactly one Owner (moved only by atomic transfer, demoting the former Owner to Admin).
- Members and schedulable Resources are separate records linked explicitly: adding a Resource never
  grants access, and inviting a member never creates a Resource.
- Admission approval is for joining only; **Suspend** is the only way to cut off a member. The
  operator's `admission:revoke` withdraws an approval only from someone who has not joined a company,
  and refuses members. When SMTP is unconfigured, address confirmation and password reset are
  refused while invitations fall back to a one-time copyable link in the UI.
- Open sign-ups share one queue across every company on the installation (owner, 2026-12-26; may be
  revisited). A person who signs up without an invitation is listed to every company, the first
  decision applies to all of them, and approval adds the person to the approving company only. A
  declined person can still be approved from **Declined** by any company. Invited people are listed
  only to their own company.
- An Owner or Admin's approval and the membership it grants are saved together or not at all, even
  while the person's email domain is not allowed yet. An operator approval names no company, so with
  more than one company it cannot lead to a membership.
- Administrative password resets for other members are deferred (handled by operator CLI commands).
  Changing or resetting a password ends every session. Ownership transfer, full import,
  company-wide people anonymisation and self-account deletion each require a single-use,
  intent-bound password confirmation (no time-based fresh-session window). Self-account deletion
  requires transferring ownership first and preserves former user IDs on audit history.
- View as member is identity-wide, read-only, audited, time-limited, checks both actor and target
  permissions on every request, and refuses all writes and stale view-as contexts.
- The first identity comes from the operator's bootstrap invitation and names the first company in
  the browser; open sign-up is refused until that company exists, and no environment variable
  grants ownership.
- Production requires an HTTPS public URL (plain HTTP is loopback-dev only). Unsafe requests are
  accepted only from the public origin or configured HTTPS extra origins; refusals still carry
  security headers. There is no CSP report route and no shipped analytics.
- Audit rows are written inside the mutation transaction and pruned on a retention schedule with
  view-as events.
- API errors use `{ errors: [{ code, message }] }` (with Vine `field` and `rule` on 422 validation
  failures), keeping package error codes intact.

## AdonisJS framework departures

The AdonisJS documentation is the reference. A departure is a cost any later product built on this
stack inherits, so prefer aligning. A new departure is decided in an issue before the code that
needs it.

1. Product models use `@kevinjohn/adonisjs-lucid-scoped-models` to require an explicit company
   scope for reads, bulk updates and deletes. Instance writes require a valid company and reject
   changes to a persisted row's company. Bulk updates must leave the company column untouched.
   Services authorise the company inside the transaction and pass that company and the transaction
   client to the query.
2. Product instants are stored and sent as canonical UTC ISO strings with milliseconds through
   `isoTimestampColumn` because Lucid's SQLite date-time format drops milliseconds and `updatedAt`
   is compared for exact equality. Boolean flags use `booleanColumn` because the SQLite driver
   reads them back as `0` and `1`.
3. CSRF protection uses `@kevinjohn/adonisjs-origin-guard` (`Origin` / `Sec-Fetch-Site`), not
   Shield's XSRF token (`shield.csrf.enabled` is `false`).
4. Company permissions are authorised inside the request transaction through
   `@kevinjohn/adonisjs-access-control` after route middleware checks membership. Controllers do
   not call Bouncer, and the product defines no Bouncer policies or abilities. Package
   authorisation callbacks (such as Account Admission's decision and list hooks) answer through the
   same transactional rules.
5. `start/resource_limits.ts` strips any client-supplied `X-Request-Id` header before AdonisJS
   builds `HttpContext`, because `generateRequestId: true` otherwise adopts incoming headers.
6. Every database test group starts from wipe and migrate. Groups that send no HTTP request and
   never reach Account Kit run each test in a global transaction; HTTP and Account Kit groups reset
   rows through fixture helpers because Account Kit requires top-level transactions and the rate
   limiter's database store contends for SQLite's single pooled connection.
7. Credential and bearer-token routes validate `{ data: request.body() }` (via `requestData`) so
   passwords and tokens are never accepted from URL query strings; all other routes use
   `request.validateUsing(validator)`.
8. Account Kit owns sign-in, sessions and credential checks. `User` does not compose
   `withAuthFinder`, and product code never calls `verifyCredentials`.
9. Sessions use the database store in every environment, tests included (`.env.test` does not set
   `SESSION_DRIVER=memory`), because Account Kit's session protection requires a revocable
   database-backed store. API tests sign in through `loginAsSession`.
10. `app/middleware/body_parser_middleware.ts` wraps the framework body parser to allow a 20 MB
    JSON body on the import preview and import routes while keeping the 1 MB default elsewhere,
    because `@adonisjs/bodyparser` accepts only one global limit.
11. `useAuthStatus` in `apps/frontend/src/auth/AuthProvider.tsx` uses `useQuery` directly rather
    than `api.<route>.queryOptions(...)` so auth checks can publish through `publishAuthCheck`,
    trigger `revalidatePlanning`, and join or replace in-flight reads via `query.fetch`.
12. `app/middleware/session_middleware.ts` wraps the framework session middleware so public pages,
    their redirects and missing assets (the `spa_fallback` route) never get a session cookie,
    because `@adonisjs/session` has no per-route opt-out and the Masquerade context middleware
    needs the session before any named middleware runs.

## Releases and distribution

- Native Node behind a loopback TLS proxy is the primary installation. Pre-built Linux release
  tarballs, source builds from release tags and release-tagged container images (never built on PRs
  or pushes to `main`) are the only distribution channels; adding another requires an owner
  decision. SMTP is the only mail transport.
- Until `v1.0.0` (or the first external installation), migrations may be edited in place and
  external names (wire fields, routes, environment variables, storage keys, error codes, export
  format, tables and columns) are not frozen. Once released, migrations are append-only
  (`disableRollbacksInProduction: true`) and external renames require a migration and owner
  approval.
- Patch and minor dependency updates preserve declared Node, TypeScript, browser and production
  host baselines; raising any baseline is a separate decision.
- Keep formatting, type checking, lint, dependency security checks, builds and meaningful unit,
  functional and browser tests. No coverage floor, file-size cap, test-size cap or suppression
  ratchet; add mechanical checks only for concrete owner-set rules.
- CapacityLens names and logos are not granted by the repository's GPL-3.0-or-later licence.
