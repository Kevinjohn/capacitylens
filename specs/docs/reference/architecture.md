---
title: Architecture
description: Where each CapacityLens capability lives, how a planning write travels from route to commit, and which tests establish each guarantee.
---

# Architecture

This page is for contributors reading the code for the first time. It names the module that owns
each capability, the transaction it runs in, where authorization is checked, where the response is
projected, and the tests that pin it. Product rules and framework departures are recorded in
[`specs/decisions.md`](https://github.com/Kevinjohn/capacitylens/blob/main/specs/decisions.md); naming and
error rules are in [Code standards](./code-standards.md). The page cites files, not line numbers.

## Responsibility map

The repository has three workspaces. `packages/shared` is pure domain and wire-contract code and
never imports backend code.

```text
apps/backend/
  app/controllers/        HTTP contracts: one controller per route family
  app/validators/         Vine schemas; the only runtime schema for request bodies
  app/services/
    planning_service.ts   planning facade: read, archive read, mutate
    planning/             planning internals: execute, writer, restoration, entity rules, reader projection
    planning_revision_service.ts  company planning revision (shared by every product writer)
    state_repository_service.ts   reads one company's rows on a given transaction
    auth/                 withActor, live company role, view-as, password confirmation, sign-in glue
    account_kit/          product callbacks the Account Kit calls (admission, invitations)
    admission/            admission HTTP mapping and errors
    membership/           member directory, role and status changes, ownership transfer
    member_resources/     member-to-resource links
    operator/             stopped-server operator work: reset, owner recovery, initialisation
    health/               database readiness check
  app/models/             Lucid models; every scoped row carries its company id
  app/transformers/       company summary, member and admission request response shapes
  app/middleware/         account gate, company scope, headers, logging
  app/exceptions/         global error-to-HTTP mapping
  start/                  routes, kernel middleware stacks, env schema and production refusals,
                          Node version gate, start-up schema check
  config/                 Account Kit, admission, masquerade, backup, session and mail config
  providers/              package callbacks, hourly maintenance and the backup scheduler
                          lifecycle
  commands/               app:upgrade, app:reset, company:initialize,
                          owner:reset-password
  database/               migrations, schema rules and seeders
  tests/                  Japa: functional (HTTP and SQLite) and unit suites
apps/frontend/src/
  components/             screens and editors, grouped by feature
  data/planning/          planning cache, intent builders, two transports
  store/                  zustand store; slices wire the planning cache into the UI
  auth/                   session status, access screens, view-as and permission context
  lib/                    pure UI helpers
  api/planningContracts.ts  planning wire types derived from the generated route registry
packages/shared/src/
  domain/                 roles and access thresholds, lifecycle, company separation, placement rules
  types/                  entity types
  lib/                    dates, working days, colours, ids, integrity checks
  account/, api/, data/   account roles and validation, HTTP error shapes, export format and seed data
```

The rest of `apps/backend/app/services` includes single-purpose modules: `anonymisation_service.ts`,
`company_import_service.ts` (export import), `first_company_setup_service.ts`,
`initial_company_defaults_service.ts`, `account_operation_service.ts` (operation headers and error adapter), `audit_service.ts`,
`logging_safety.ts` and `schema_integrity_service.ts`.

## One planning write, end to end

Diana Prince changes a booking on the Themyscira rebrand from 4 to 8 hours a day. The allocation
editor sends a request of this shape:

```http
POST /api/v1/companies/:companyId/planning/mutations
{ "mutationId": "<uuid>", "baseRevision": 41, "historyId": "<page-history-uuid>",
  "intent": { "operation": "allocation.update", "id": "<id>", "changes": { "hoursPerDay": 8 } } }
```

The editor checks the captured company revision before Save. The wire contract also accepts an
optional `expectedUpdatedAt`, such as `2026-11-30T10:00:00.000Z`, which the server compares with the
stored row. The allocation editor omits it. See the
[catalogue gaps](https://github.com/Kevinjohn/capacitylens/blob/main/specs/user-stories/GAPS.md#differences-requiring-reconciliation).

Three middleware gates run, in this order, before the controller and can refuse:

1. The Masquerade package's context middleware (router stack, registered in
   `apps/backend/start/kernel.ts`) runs on routes using the effective guard
   (`middleware.auth({ guards: ['web_effective'], access })` in `start/routes/*`).
   It admits the view-as mode and requires a current context header on unsafe methods (428
   `E_MASQUERADE_CONTEXT_REQUIRED`). It refuses a stale header on any method (409
   `E_MASQUERADE_CONTEXT_CHANGED`). View as member blocks unsafe requests and reads marked
   `sensitive()` (403 `E_MASQUERADE_ACTION_BLOCKED`).
2. The named `auth` middleware runs the account gate
   (`apps/backend/app/middleware/account_gate_middleware.ts`) with the route's `access` option
   before authenticating. Account Admission's `AdmissionMiddleware` requires a valid session,
   confirmed address and admission on an `admitted` route. Account Kit's
   `ManagedAccountMiddleware` requires a valid session on a `limited` route. Without a valid
   session the answer is 401 `{ errors: [{ code: 'E_SIGN_IN_REQUIRED', message: 'Sign-in required.' }] }`.
3. On a route with `:companyId` in its path, `apps/backend/app/middleware/company_scope_middleware.ts`
   runs Access Control's `scope` middleware for the authenticated user (the target under View as
   member). A user without an active membership receives 403 `E_ACCOUNT_MEMBERSHIP_LOST` on
   planning routes and 403 `E_IDENTITY_AUTHORIZATION_DENIED` elsewhere.

Then, in order:

1. `apps/backend/start/routes/planning.ts` maps the one mutation route
   (`api.planning_mutations.store`) to `PlanningMutationsController.store`; the body's intent, not
   the URL, names the operation.
2. `apps/backend/app/controllers/planning_mutations_controller.ts` validates the body with
   `ctx.request.validateUsing(planningMutationValidator)` from
   `apps/backend/app/validators/planning.ts`, whose union covers every operation.
3. The controller records the validated operation as `planningOperation` on the request's
   completion log line (`apps/backend/app/middleware/request_logging_middleware.ts`).
4. The controller calls `withActor` (`apps/backend/app/services/auth/current_actor_service.ts`).
   It captures the effective context and opens Account Kit's `withCurrent` transaction. The Kit
   checks the session, credential revision and registry under the account lock. The product
   checks confirmed admission and verifies that any view-as context belongs to the real actor.
5. `mutatePlanning` in `apps/backend/app/services/planning_service.ts` receives the verified actor,
   the transaction handle and the validated input.
6. `resolvePlanningAccess` resolves the effective actor (view-as re-check in
   `apps/backend/app/services/auth/masquerade_mode_service.ts`), the live membership role
   (`getActiveMembership` in `apps/backend/app/services/auth/authorization_service.ts`), the Access Control
   `planning:read` permission for that role. `canWrite` is the `planning:write` permission, false
   under View as member. The commit path reads company data when preparing the intent.
7. The write is refused unless `canWrite` holds.
8. Idempotency: a row in `planning_mutations` with this `mutationId` means `E_MUTATION_ID_REUSED`.
   The hourly maintenance pass (`StorageMaintenanceService`) deletes markers 30 days after their
   commit, except one whose restoration group is still pending, and audit entries after 365 days.
9. `assertPlanningBaseRevision` (`apps/backend/app/services/planning_revision_service.ts`) refuses a stale
   `baseRevision` with `E_STALE_REVISION`.
10. Before image, from `apps/backend/app/services/state_repository_service.ts`. An allocation,
    time-off or closure intent reads with `readMutationStateWithClient` only the rows its rules,
    capacity advisory, receipt and audit reach: every company, catalogue and closure row, plus,
    for an allocation intent, the allocations and time off of each resource it books and the
    repeat series a "this and later" delete reaches, and for a time-off intent the entries it
    names (`resolveMutationScope` in `apps/backend/app/services/planning/mutation_scope.ts`).
    Catalogue, resource, settings and restore intents, whose rules read across the company, and
    bulk lists of more than 500 ids read the whole company with `readStateWithClient`.
    Both reads, like every company state read, build no model instance: each table's model
    query keeps its company and soft-delete scopes, runs the model's own `before:fetch` hooks
    (Lucid skips them for plain rows), reads plain rows with `pojo()`, and `serializeStoredRows`
    (`apps/backend/app/services/models/stored_rows.ts`) applies the model's column options as
    `serialize()` would. A timestamp column's `consume` checks the stored string and returns it
    unchanged, so the stored string is sent without building a date-time.
    A model read on a transaction adds two listeners per row to it.
    `structuredClone` copies what was read into the working state the write changes.
11. `executePlanningIntent` (`apps/backend/app/services/planning/planning_execution_service.ts`) re-checks the write
    permission and hands the intent to its operation's handler in
    `apps/backend/app/services/planning/handlers/`, whose `writeEntity` (`apps/backend/app/services/planning/entity_write_service.ts`) applies
    the privacy gate, existence check, the `expectedUpdatedAt` precondition, `prepareEntityWrite`
    from `apps/backend/app/services/planning/entity_rules.ts` and the working-day gate when the
    resource changes, and `writeRow` (`apps/backend/app/services/planning/planning_writer_service.ts`) runs the SQL
    update.
12. After image: the working state, which each write updates as it persists a row.
13. `E_NO_CHANGE` guard: if the before and after images are semantically equal, the throw rolls the
    update back.
14. Restoration guard: a catalogue change to privacy, code name or activity kind that would clear
    pending restoration groups needs an exact confirmation count. An hours change skips it.
15. `advancePlanningRevision` moves the company revision forward once.
16. The commitment marker is inserted into `planning_mutations`.
17. `buildProjectionChanges` diffs the active before and after rows as projected for the
    reader's role. Those projected changes go in the receipt.
18. `writeAudit` (`apps/backend/app/services/audit_service.ts`) records the operation using
    `listAuditedEntities`. The service also saves or discards the page's history. Any failure
    here rolls back the rows, revision and marker together.
19. The receipt carries `status: 'committed'`, `mutationId`, `revision`, `restoration`,
    `changes` and `history`, plus archive impact or save advisory fields when applicable.
    `withCurrent` commits on successful completion. The controller then serializes the receipt.
20. Refusals and faults reach the common [exception handler](./adonisjs-conventions.md#exceptions).
    A client may lose the reply after commit.

To time this path and the planning read at agency scale, run `benchmark:planning` from
`apps/backend` on a scratch database under the system temporary directory, once per scale (`small`,
`medium` or `large`). It prints p50, p95 and maximum times for the service call and its whole
transaction, and how much of each call reads and copies company rows; `--iterations` and `--warmup`
set the number of calls. It also times the same rows as plain SQL and as model instances, for
comparison with the state read. It is a manual measurement, not part of any test suite or gate:

```sh
dir="${TMPDIR:-/tmp}/capacitylens-benchmark"
mkdir -p "$dir"
CAPACITYLENS_DB="$dir/large.db" node ace benchmark:planning --scale large
rm -rf "$dir"
```

## Planning failures

Planning refusals use `{ errors: [{ code, message }] }`. A Vine request validation failure
returns a 422 with one entry per issue, including its `field` and `rule`. A domain validation
refusal returns a 422 with its product error entry.

| Code | HTTP | Meaning |
| --- | --- | --- |
| `E_VALIDATION_ERROR`, `E_VALIDATION_REFUSAL` | 422 | Malformed body, route and intent disagree, or a domain rule refused: the first code from a request validator, the second from the product |
| `E_AUTHORIZATION_DENIED` | 403 | Role, privacy field, settings access or restoration ownership refused |
| `E_ACCOUNT_MEMBERSHIP_LOST` | 403 | No active membership, or the company row is gone |
| `E_STALE_REVISION` | 409 | `baseRevision` is not the current company revision, or `expectedUpdatedAt` no longer matches the stored row; nothing was written |
| `E_MUTATION_ID_REUSED` | 409 | This `mutationId` already committed. The browser refreshes planning and asks the person to check the result |
| `E_NO_CHANGE` | 400 | The intent would change nothing; no revision, marker or audit |
| `E_RESTORATION_CONFIRMATION_REQUIRED` | 409 | Pending restoration groups would be cleared; body has `restorableItemCount` |
| `E_RESTORATION_CONFIRMATION_STALE` | 409 | The confirmed count no longer matches; body has the new count |
| `E_PLANNING_CONFLICT` | 409 | Built-in client, frozen setting or restoration conflict; the message names why |
| `E_EMPTY_HISTORY` | 409 | Undo or redo has no step in that direction; nothing was attempted |
| `E_MASQUERADE_*` | 403, 409, 428 | Refused by the view-as context middleware before the controller |
| Account Kit and Account Admission codes | Package | Session, address or admission refusals (`E_ADMISSION_REQUIRED` 403) pass through |
| `E_SIGN_IN_REQUIRED` | 401 | No valid session |
| `E_INTERNAL_SERVER_ERROR` | 500 | Unexpected failure. A fault inside the transaction rolls it back. The browser treats a failed reply as inconclusive |

Planning operation exceptions carry their own status and code. The browser reads the first
error entry and handles `E_PLANNING_CONFLICT` and `E_EMPTY_HISTORY` as 409 conflicts.

A request that times out or loses its response may or may not have committed. The browser sends
nothing new: it refetches, shows the server's state, clears undo history and records an
`unconfirmed` outcome, which asks the person to check that their change is there.

## Planning internals other modules import

`apps/backend/app/services/planning/` is private to the facade and the planning controller, with
three deliberate exceptions:

- `access_grant.ts` `PlanningAccessGrant`: the access grant type the planning engine consumes.
- `entity_rules.ts` `TABLE_NAMES`: the scoped table list for export import and example data.
- `server_timestamp.ts` `createServerRevision`: row timestamps for anonymisation.

`planning_revision_service.ts` and `state_repository_service.ts` sit outside the directory on purpose: every
product writer advances the revision, and export, import and anonymisation read rows the same way.

## Browser ownership

One `createPlanningCache` in
`apps/frontend/src/data/planning/planningCache.ts` owns the confirmed planning cache,
the page's in-memory history id and the single pending write. The server holds the Undo/Redo history
for that id; each read reports only whether Undo and Redo are available. The store
wires it in `apps/frontend/src/store/slices/planningSessionSlice.ts`; nothing else writes planning rows
in the browser, and nothing is persisted.

- `apps/frontend/src/data/planning/planningIntents.ts` builds the intent for a
  gesture. A build with no difference returns `null` and nothing is sent.
- `apps/frontend/src/store/planningCapacity.ts` builds the grid window's and the Capacity Overview's
  figures from the confirmed rows and the server's today with the shared `buildCapacitySection`;
  panning and zooming send no request.
- `apps/frontend/src/components/scheduler/pendingVisualOverlay.ts` draws the one write in flight
  over the confirmed rows: while the phase is `writing` a new allocation create, update,
  reassignment or delete, the grid draws a faded bar outside pointer reach. Moves and resizes
  use the proposed placement, and deletion marks the existing bar pending. This overlay only
  affects display. Capacity uses the confirmed rows, and leaving `writing` ends the overlay.
- `revalidatePlanning` in the session slice is the tab check: when the page becomes visible, and
  each minute while it is, a `ready` cache reads quietly with `ifRevision`, at most once every 30
  seconds; a `failed` cache, or a write whose read failed, retries its read.
- Runtime planning uses HTTP in `apps/frontend/src/data/planning/planningTransport.ts`. Unit tests
  use an explicit response stub without planning rules; shared domain, backend and browser tests
  cover scheduling and mutation rules against the server.
- Wire types come from the generated Tuyau route registry through
  `apps/frontend/src/api/planningContracts.ts`. They are type aliases only; the backend Vine
  validators are the only runtime schema.

The planning cache has five phases: `idle`, `loading`, `ready`, `failed` and `writing`.
An acknowledged, refused or unconfirmed result is recorded as the last write.

| From | Event | To |
| --- | --- | --- |
| any | New company, identity or view-as context | `loading`, or `idle` with no context |
| ready | Quiet revision check starts | `ready` while reading |
| ready, failed | Ordinary read starts | `loading` |
| loading, ready | Read succeeds | `ready` with reported Undo and Redo availability. An unchanged response refreshes metadata without replacing rows |
| loading, ready | Read fails without ending scope | `failed`, keeping the last confirmed rows |
| any | Planning returns 401 | `idle`. Clear rows and page history and recheck sign-in |
| any | A complete company-directory read proves the active company is unavailable | Clear the active company and discard its planning scope |
| ready | Write, Undo or Redo sent | `writing` with a fresh mutation ID |
| writing | Valid receipt | Record the acknowledgement and apply rows if the base still matches. Read again for history. If the read fails, keep the commitment and the read error while waiting for reconciliation |
| writing | Receipt read succeeds | `ready`, with the history availability reported by the read |
| writing | Stale revision or another ordinary 409 | Record refusal and refetch. Reconciliation can clear the recorded refusal before a notice is visible |
| writing | Known refusal such as no change, 422 or a 403 that keeps scope | `ready` with refused last write. A refused history step also initiates a read |
| writing | Restoration confirmation required | Show the count. Resend the same execution once with consent or keep the draft on cancel |
| writing | Lost or invalid reply, 408, 5xx or reused commitment ID | `loading` with an unconfirmed outcome and a new history ID. The read settles to `ready` or `failed` |

These transitions are pinned in `apps/frontend/src/data/planning/planningCache.test.ts`,
`apps/frontend/src/data/planning/planningCache.access.test.ts`,
`apps/frontend/src/data/planning/planningCache.accessChanges.test.ts`,
`apps/frontend/src/data/planning/planningCache.sessionScope.test.ts`,
`apps/frontend/src/data/planning/planningCache.scopeTransitions.test.ts`,
`apps/frontend/src/data/planning/planningCache.history.test.ts`,
`apps/frontend/src/data/planning/planningCache.historyTransitions.test.ts`,
`apps/frontend/src/data/planning/planningCache.readTransitions.test.ts`,
`apps/frontend/src/data/planning/planningCache.reconciliation.test.ts`,
`apps/frontend/src/data/planning/planningCache.uncertainWrites.test.ts`,
`apps/frontend/src/data/planning/planningCache.writeTransitions.test.ts`,
`apps/frontend/src/data/planning/restorationConfirmation.test.ts`,
`apps/frontend/src/data/planning/typedPlanningFlow.test.ts`,
`apps/frontend/src/store/useStore.planningOwnership.test.ts` and
`apps/frontend/src/components/ImportExport.test.tsx`.

## Capability map

Backend paths are relative to `apps/backend/`. Every product transaction is the Account Kit
`withCurrent` transaction opened by `withActor` unless the row says otherwise; "live role" means
`getActiveCompanyRole` or `assertCompanyPermission` read inside that transaction.

| Capability | Entry | Owning module | Transaction owner | Live authorization check | Projection point | Failure codes | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Planning read | `GET …/planning`; scheduler | `app/services/planning_service.ts` `readPlanning` | Read-only `withActor`; access, revision and rows on one handle, rows read without model instances (write path step 10); when `ifRevision` matches, no planning slice is read or sent. The company time zone is still read to calculate Today. Access, revision, Today and history are returned; the browser builds capacity from the rows | `resolvePlanningAccess`: view-as actor, live membership, `planning:read` ability | `projectStateForReader` by role | `E_ACCOUNT_MEMBERSHIP_LOST`, `E_AUTHORIZATION_DENIED`, 401, Kit codes | `tests/functional/planning/http_contract.spec.ts`, `tests/functional/planning/transactions.spec.ts`, `tests/functional/state/state_rows_read.spec.ts`, `tests/unit/planning/state_projection.spec.ts` |
| Archive recovery read | `GET …/planning/archive`; archive screens | `app/services/planning_service.ts` `readArchiveRecovery` | Read-only `withActor` | `resolvePlanningAccess` plus `canWrite` (false under view-as) | `archiveRecovery` role-projected rows (identity-only for Editors; adds resource `detail` for Owner and Admin) | `E_AUTHORIZATION_DENIED`, `E_MASQUERADE_ACTION_BLOCKED`, `E_ACCOUNT_MEMBERSHIP_LOST` | `tests/functional/planning/archive_recovery.spec.ts` |
| Allocation intents | `POST …/planning/mutations`, `allocation.*`; scheduler | `app/services/planning/handlers/allocation_intent_service.ts`, `app/services/planning/planning_writer_service.ts` | `withActor` in `mutatePlanning` | `resolvePlanningAccess`, `planning:write` ability, access grant re-check, privacy gate | `buildProjectionChanges` | Planning failure table | `tests/functional/planning/http_contract.spec.ts`, `tests/functional/planning/availability.spec.ts`, `tests/functional/planning/company_bulk.spec.ts` |
| Catalogue intents | `POST …/planning/mutations`, `catalogue.*`; catalogue editors | `app/services/planning/handlers/catalogue_intent_service.ts`, `app/services/planning/entity_rules.ts` | `withActor` in `mutatePlanning` | As allocation, plus owner-only privacy fields and the built-in client | `buildProjectionChanges` | Failure table, restoration confirmation, `E_PLANNING_CONFLICT` | `tests/functional/planning/operations.spec.ts`, `tests/functional/planning/independent_operations.spec.ts` |
| Resource intents | `POST …/planning/mutations`, `resource.*`; people screens | `app/services/planning/handlers/resource_intent_service.ts` | `withActor` in `mutatePlanning` | As allocation | `buildProjectionChanges` | 422, `E_AUTHORIZATION_DENIED`, `E_NO_CHANGE` | `tests/functional/planning/operations.spec.ts`, `tests/unit/planning/planning_typed_operations.spec.ts` |
| Time-off intents | `POST …/planning/mutations`, `timeOff.*`; time-off screen | `app/services/planning/handlers/time_off_intent_service.ts`, `app/services/planning/restoration_service.ts` | `withActor` in `mutatePlanning` | As allocation, plus note visibility | `buildProjectionChanges`; notes nulled by role | 422, `E_AUTHORIZATION_DENIED`, `E_NO_CHANGE` | `tests/functional/planning/restoration_catalogue.spec.ts`, `tests/functional/planning/planning_operations.spec.ts` |
| Closure intents | `POST …/planning/mutations`, `closure.*`; time-off screen | `app/services/planning/handlers/closure_intent_service.ts` | `withActor` in `mutatePlanning` | As allocation | `buildProjectionChanges` | 422, `E_AUTHORIZATION_DENIED`, `E_NO_CHANGE` | `tests/functional/planning/planning_operations.spec.ts` |
| Settings intent | `POST …/planning/mutations`, `settings.update`; settings | `app/services/planning/handlers/settings_intent_service.ts` `update` | `withActor` in `mutatePlanning` | As allocation; capacity overview access needs Owner or Admin | `buildProjectionChanges` | `E_AUTHORIZATION_DENIED`, `E_NO_CHANGE`, `E_PLANNING_CONFLICT` for a frozen setting | `tests/functional/planning/settings_frozen.spec.ts`, `tests/functional/planning/planning_operations.spec.ts` |
| Restore group | `POST …/planning/mutations`, `planning.restoreGroup`; no browser caller | `app/services/planning/restoration_service.ts` `restoreGroup` | `withActor`; group consumption and reinsertion share it | As allocation, plus same actor and session as the deleting one | `buildProjectionChanges` and the consumed handle | `E_AUTHORIZATION_DENIED`, `E_STALE_REVISION`, `E_PLANNING_CONFLICT` | `tests/functional/planning/restoration_allocations.spec.ts`, `tests/functional/planning/restoration_sessions.spec.ts`, `tests/functional/planning/retained_restoration.spec.ts` |
| Undo and redo | `POST …/planning/undo`, `…/planning/redo`; scheduler Undo and Redo | `app/services/planning_service.ts` `stepPlanningHistory`, `app/services/planning/planning_history_service.ts`, `app/services/planning/inverse.ts` | `withActor`; the stored intent commits as an ordinary mutation; a refused step ends its history in a second `withActor` | As the stored intent, plus same actor, session, page history and revision as the last write | `canUndo` and `canRedo` only; stored intents never leave the server | `E_AUTHORIZATION_DENIED`, `E_STALE_REVISION`, `E_EMPTY_HISTORY`, `E_PLANNING_CONFLICT` | `tests/functional/planning/history.spec.ts`, `tests/functional/privacy/restricted_replies.spec.ts` |
| Sign-in, session, revocation | `/api/v1/auth/*`; sign-in and reset screens | Account Kit; `app/services/auth/password_sign_in_service.ts`, `app/controllers/password_resets_controller.ts`, `app/controllers/password_controller.ts` | Kit `login`, `revokeCredential`, password change and reset transactions; tracking in `withActor` | Kit session, revision and registry check under the account lock on every request | `app/services/auth/user_projection.ts` | 401, 429, `E_SIGN_UP_CLOSED`, `E_CURRENT_PASSWORD_INCORRECT`, `E_INVALID_TOKEN` | `tests/functional/auth/password_sessions.spec.ts`, `tests/functional/auth/recovery.spec.ts` |
| Boot read | `GET /api/v1/bootstrap`; cold page load and manual checks (refresh, retry, a sign-in change in another tab, the company setup conflict) read and store the company directory; background rechecks send `includeCompanies=0` and skip it | `app/services/auth/bootstrap_service.ts` | Masquerade status outside product transactions, then one limited `withActor` for the session gates and the company directory | The gates in that transaction (confirmed address, admission, no company setup, no membership required) before the directory is listed; nothing listed under view-as | `app/services/auth/user_projection.ts`, `CompanySummaryTransformer` | 422 for an `includeCompanies` value other than `0` or `1`; 429; a signed-out or revoked session answers 200 with the sign-in flags | `tests/functional/auth/bootstrap.spec.ts` |
| Admission | `/api/v1/admission*`; limited screens and Waiting for approval | Account Admission `AccountAdmission`; `app/services/account_kit/admission_rule_service.ts`, `app/services/membership/admission_membership_service.ts` | Account Admission transaction. Explicit membership completion uses `withActor` | Applicant uses their raw verified session. Manager list (25 a page per status, email search) and decisions require admitted access and check live `invitations:manage` plus admission and decision target restrictions where applicable | `decision` in `/api/v1/auth/me` and `/api/v1/admission` | `E_ADMISSION_REQUIRED`, `E_COMPANY_SETUP_REQUIRED`, `E_MEMBERSHIP_SUSPENDED` | `tests/functional/auth/admission.spec.ts` |
| Invitations | `/api/v1/invitations*`; Team & access, invite screen | Kit invitations; `app/controllers/invitations_controller.ts` and the other `invitation_*_controller.ts` files | Kit transactions; acceptance inserts the membership inside the Kit's; mail after commit when SMTP is configured, otherwise in-memory link capture returned once | `assertCompanyPermission` `invitations:manage`, re-checked by Kit callbacks; Owner never invitable | Controller `projection` (plus one-time `inviteUrl` when SMTP is unconfigured); `no-store` on token routes | `E_INVALID_TOKEN`, `E_IDENTITY_AUTHORIZATION_DENIED`, 202 committed | `tests/functional/auth/invitations.spec.ts` |
| Team read | `GET /api/v1/companies/:companyId/team`; Team & access | `app/services/membership/team_service.ts` | `withActor` for the member directory | `assertCompanyPermission` `members:manage` and `invitations:manage`, installation company match, `sensitive()` refuses View as member | `MemberDirectoryService.read` | `E_IDENTITY_AUTHORIZATION_DENIED`, `E_MASQUERADE_ACTION_BLOCKED`, `E_MULTIPLE_COMPANIES` | `tests/functional/auth/team.spec.ts` |
| Member list | `GET …/members?status=&search=&page=`; Team & access Members and Suspended members | `app/services/membership/member_directory_service.ts` `listManaged` | Read-only `withActor` | `assertCompanyPermission` `members:manage`, `sensitive()` refuses View as member | `MemberTransformer.paginate` with the paginator's metadata | `E_IDENTITY_AUTHORIZATION_DENIED`, `E_MASQUERADE_ACTION_BLOCKED`, 422 | `tests/functional/membership/member_list.spec.ts` |
| Invitation list | `GET …/invitations?search=&page=`; Team & access Invitations | `app/services/admission/invitation_service.ts` `listPage` | Kit list transactions; every open invitation is read, then matched, ordered and paged in memory | `requireInvitationManager`: `assertCompanyPermission` `invitations:manage`, installation company match; `sensitive()` refuses View as member | `InvitationTransformer.paginate` with the paginator's metadata | `E_IDENTITY_AUTHORIZATION_DENIED`, `E_MASQUERADE_ACTION_BLOCKED`, 422 | `tests/functional/auth/invitation_list.spec.ts` |
| Membership and roles | `PATCH …/members/:userId`, `…/members/:userId/status`, `DELETE …/members/:userId/sessions`; Team & access | `app/services/membership/member_mutation_service.ts` | `withActor` with `@kevinjohn/adonisjs-request-deduplication` receipts | `assertCompanyPermission` `members:manage`; Access Control management rules | `MemberMutationRequestService.run` result | `E_FORBIDDEN`, `E_OWNER_TRANSFER_REQUIRED`, `E_IDENTITY_AUTHORIZATION_DENIED` | `tests/functional/membership/member_administration.spec.ts`, `tests/functional/membership/member_access_tracking.spec.ts` |
| Member↔resource links | `…/members/:userId/resource-link`; Team & access | `app/services/member_resources/member_resource_link_service.ts` | `withActor` with `@kevinjohn/adonisjs-request-deduplication` receipts | `members:manage`; active member; available person; occupancy | `{ resourceId, revision }` | `E_CONFLICT`, `E_FORBIDDEN`, 422 | `tests/functional/auth/admission_resource_links.spec.ts` |
| First company | `POST /api/v1/installation/company`; setup screen | `app/services/first_company_setup_service.ts`, `app/services/initial_company_defaults_service.ts` | `withActor` plus `account_transaction_lock`; all rows in one transaction | Admitted sole user, no company or membership, checked under the lock | `companySetupRequired`; 201 `{ companyId }` | `E_COMPANY_SETUP_UNAVAILABLE`, `E_FIRST_COMPANY_PENDING`, `E_SIGN_UP_CLOSED` | `tests/functional/auth/first_company_setup.spec.ts` |
| Ownership transfer | `POST …/ownership-transfer`; Team & access | `app/services/membership/ownership_transfer_service.ts` | One `withActor` holds the receipt and, on fresh execution, password confirmation, Access Control ownership transfer, revision and audit | Both paths require active membership and refuse View as member. Fresh execution requires the sole active Owner, an active Admin target and single-use password confirmation. Replay matches the actor and target against the receipt. | Receipt `{ fromUserId, toUserId }` | `E_TARGET_INELIGIBLE`, `E_PASSWORD_CONFIRMATION_REQUIRED`, `E_IDENTITY_AUTHORIZATION_DENIED` | `tests/functional/membership/ownership_transfer.spec.ts`, `tests/functional/privacy/password_confirmation_bindings.spec.ts` |
| View-as | `/api/v1/masquerade`, `…/masquerade`; Team & access | `@kevinjohn/adonisjs-masquerade`; `app/services/auth/masquerade_control_service.ts`, `app/services/auth/masquerade_mode_service.ts` | Package control-store transaction, outside product transactions | Package policy; middleware refuses writes; target role re-checked in each product transaction | `readCurrentMasquerade` | `E_MASQUERADE_ACTION_BLOCKED`, `E_MASQUERADE_CONTEXT_CHANGED`, `E_MASQUERADE_CONTEXT_REQUIRED` | `tests/functional/auth/masquerade.spec.ts` |
| Company state read | `GET /api/v1/state`; direct API read (retired from UI flows) | `app/controllers/company_state_controller.ts` `show` | Read-only `withActor` | Effective actor and live role; inactive rows require the capability of the effective stored role | `projectStateForReader` by role | 400, 401, 403 | `tests/functional/data_routes.spec.ts`, `tests/functional/auth/native_authorization.spec.ts` |
| Export | `GET /api/v1/companies/:companyId/export`; import/export screen | `app/controllers/company_export_controller.ts` `show` | Read-only `withActor` | Effective member through `resolvePlanningAccess`; inactive rows require the capability of the effective stored role | Serialised export document, `full` only for the Owner | 400 `E_INVALID_IMPORT`, 401, 403 `E_ACCOUNT_MEMBERSHIP_LOST`, 409 `E_MASQUERADE_CONTEXT_CHANGED`, 428 `E_MASQUERADE_CONTEXT_REQUIRED` | `tests/functional/company_export.spec.ts` |
| Import preview and apply | `POST /api/v1/import/preview`, `POST /api/v1/import`; import screen | `app/services/company_import_service.ts` | Parse outside; preview read-only `withActor`; apply spends the password confirmation, replaces rows, audits in one `withActor` | Live Owner, not viewing as; password confirmation bound to company, session and document | `{ baseRevision, imported, changed, companyName, counts }` (preview); `{ imported, changed, revision }` (apply) | `E_PASSWORD_CONFIRMATION_REQUIRED`, `E_IMPORT_SNAPSHOT_STALE`, `E_IMPORT_ID_COLLISION` | `tests/functional/import_apply.spec.ts`, `tests/functional/privacy/password_confirmation_bindings.spec.ts` |
| Anonymise resource | `POST …/resources/:id/anonymisation` | `app/services/anonymisation_service.ts` | `withActor`: scrub, restoration purge, audit, revision | Not viewing as; `resources:anonymise` ability (Owner or Admin) | 204 | 403, 404 | `tests/functional/anonymise.spec.ts`, `tests/functional/auth/native_authorization.spec.ts` |
| Anonymise company | `POST …/anonymisation` | `app/services/anonymisation_service.ts` | `withActor`: password confirmation spend then scrub, audit, revision | Live Owner and a single-use password confirmation | 204 | `E_PASSWORD_CONFIRMATION_REQUIRED` | `tests/functional/anonymise.spec.ts`, `tests/functional/privacy/password_confirmation_bindings.spec.ts` |
| Backup, restore, upgrade | `db:backup create/list/verify/prune/restore-prepare`, daily scheduler, `app:upgrade`; [Backups and restore](../self-hosting/backups-and-restore.md) | `@kevinjohn/adonisjs-sqlite-backup`, `providers/backup_provider.ts`, `commands/app_upgrade.ts` | Package one-step online copy and verification; reset borrows the exclusive operator handle; upgrade uses Lucid per-migration transactions; restore stages a verified copy before upgrade | Operator shell access; private local root outside the live database; stop the service for recovery | READY bundles; maximum manifest creation time as `newestBackupAt` | Non-zero `db:backup`/upgrade exit, scheduled errors logged | `tests/unit/backup_provider.spec.ts`, `tests/unit/backup_config.spec.ts`, `tests/unit/upgrade_command.spec.ts`, `tests/unit/app_reset_command.spec.ts` |
| Diagnostics | `GET /api/v1/diagnostics`, `/health/ready`; diagnostics screen | `start/routes/diagnostics.ts`, `app/services/health/database_readiness_check.ts` | Diagnostics reads in `withActor`. Readiness checks connectivity and uses the migration-journal result recorded at boot | Owner or Admin in some company. Readiness is public | Server facts without paths. Diagnostics returns a flat report on 503 | 401, 403, 503 | `tests/functional/backup_diagnostics.spec.ts` |

## Which tests establish which guarantee

Backend test paths are relative to `apps/backend/`.

- **Authorization.** `tests/functional/planning/operations.spec.ts` (Viewer and route mismatches),
  `tests/functional/auth/native_authorization.spec.ts` (four-role matrix, next-transaction role
  changes), `tests/functional/auth/password_sessions.spec.ts` (revocation between admission and
  write), `tests/functional/auth/admission.spec.ts`, `tests/functional/auth/invitations.spec.ts`,
  `tests/functional/membership/ownership_transfer.spec.ts`,
  `tests/functional/privacy/password_confirmation_bindings.spec.ts` (password confirmation bindings).
- **Company isolation.** `tests/functional/planning/company_bulk.spec.ts` (bulk intents change only
  the caller's company), `tests/functional/data_routes.spec.ts` (export stays in one company),
  `tests/functional/membership/control_data_isolation.spec.ts`, `tests/unit/company_isolation.spec.ts`.
- **Atomicity and rollback.** `tests/functional/planning/transactions.spec.ts` (audit failure
  rolls back rows, revision and marker; competing drafts commit once),
  `tests/functional/planning/availability.spec.ts` (group rollback),
  `tests/functional/import_apply.spec.ts`, `tests/functional/anonymise.spec.ts`,
  `tests/functional/auth/first_company_setup.spec.ts`,
  `tests/functional/transaction_faults.spec.ts` (the transaction primitive itself).
- **Idempotency.** `tests/functional/planning/http_contract.spec.ts` (stale and duplicate
  identities never commit again),
  `tests/functional/planning/restoration_sessions.spec.ts` (late duplicates never re-apply),
  `tests/functional/membership/member_administration.spec.ts` (command receipt replay).
- **Projection and confidentiality.** `tests/unit/planning/state_projection.spec.ts`,
  `tests/functional/planning/archive_recovery.spec.ts`,
  `tests/functional/planning/operations.spec.ts` (confidential values preserved for Editors),
  `tests/functional/auth/masquerade.spec.ts` (target role for reads, real actor for audit).
- **Recovery.** `tests/functional/planning/restoration_allocations.spec.ts`,
  `tests/functional/planning/retained_restoration.spec.ts`, `tests/unit/backup_provider.spec.ts`,
  `tests/unit/upgrade_command.spec.ts`, `tests/unit/app_reset_command.spec.ts`,
  `tests/unit/owner_reset_command.spec.ts`, `tests/unit/company_initialize_command.spec.ts`.
- **Browser coordinator.** The frontend files listed under
  [Browser ownership](#browser-ownership), plus `e2e/scheduler-persistence.auth.spec.ts`, which
  drives real typed routes against SQLite.

## Account-operation replay policy on dependency upgrades

The backend pins Request Deduplication v0.11.1. Since the
[explicit replay-policy change](https://github.com/Kevinjohn/oss-adonisjs-duplicate-request-guard/pull/135),
each operation passed to `AccountOperationService.runAccountOperation` selects exactly one replay policy.
`OwnershipTransferService.transfer` supplies `authorizeReplay`. Member mutations go through
`MemberMutationRequestService.run`, which supplies the live `members:manage` check and selects
`replayVisibility: 'covered-by-access'`: that check authorises the entire stored response, because
every member operation answers only with inputs, counts or revisions the caller already received.
A new operation whose response needs a narrower visibility check supplies `authorizeReplay`
instead. Keep the policy with the operation that produces the receipt.

## Lucid soft-delete integration

The backend pins `@kevinjohn/adonisjs-lucid-soft-delete` version `0.9.3` by the asset URL of its
[tagged GitHub release](https://github.com/Kevinjohn/oss-adonisjs-lucid-soft-delete/releases/tag/v0.9.3).
The backend consumes each `@kevinjohn/*` runtime dependency from its own release asset and
the lockfile records its integrity. The conventions development tool is pinned to a Git commit.
Change a runtime package URL and its lockfile together.

The fresh baseline already declares `password_confirmations.account_session_id`, which
Confirm Action with Password 0.8.0 requires. For earlier CapacityLens installations, use the
[release-specific upgrade guidance](../self-hosting/upgrades.md). SQLite Backup 0.6.0 exposes
`BackupArchive` and `OperatorDatabase` for programmatic use. The [operator backup commands](../self-hosting/backups-and-restore.md)
still use `db:backup`. Masquerade 0.9.0 initializes its store when first resolved, after provider
boot. CapacityLens can therefore use Lucid's database service in the Masquerade configuration.

Allocation, TimeOff, Closure, Phase and Discipline use the package for restorable deletion; their
Luxon `deletedAt` attribute is the package's own Lucid date-time column, stored in Lucid's
format, and stays on the server. Client, Project, Activity and Resource have no
deletion state: archive and restore are their only lifecycle. Product
`createdAt`, `updatedAt`, `archivedAt` and `consumedAt` are canonical UTC ISO strings, declared
with `isoTimestampColumn` from `@kevinjohn/adonisjs-lucid-checked-columns`, which checks the
string on every read and write and passes it through unchanged. `database/schema_rules.ts` types
those product columns, and `users.created_at` and `users.updated_at`, as `ISOTimestamp` strings,
and leaves every other date-time column on Lucid's default `DateTime` type.

A root `withTrashed()` does not change related queries; select the mode separately on every preload.
The shared `buildActiveData` projection owns descendant hiding, using the complete parent state.
The package hides a model's own tombstone and does not implement application ancestry rules.

Archive transitions, planning revisions, audit rows and session-bound restoration groups already
exist in AdonisJS. The package integration does not introduce a public soft-delete or purge action,
a retention policy or deletion undo tokens for lifecycle models. Planning deletes for bookings,
time off, closures, phases and disciplines use package lifecycle operations. Their rows stay in
their own tables; the recovery ledger contains only expected row IDs and surviving-child links.
These five types keep internal deletion fields out of serialisation and omit deleted rows even
from inactive-inclusive state reads. A group foreign key and mandatory company-matching
guards bind each retained row to its current deletion. Session and privacy cleanup cannot affect
a replacement or a later deletion. Package lifecycle operations and database bookkeeping share the caller's
transaction; after-hooks run before commit, so dispatch external effects only after that
transaction resolves.

[Issue #1640](https://github.com/Kevinjohn/capacitylens/issues/1640) records integration commands,
results; [issue #1653](https://github.com/Kevinjohn/capacitylens/issues/1653) records planning
recovery and cleanup acceptance.

## Beta import contract (implementation) {#beta-import-implementation}

The reader-facing rules are in [Settings](/using/settings#beta-import-contract); this section is the
implementation contract.

The beta-native document has `format: "capacitylens-beta"`, `schemaVersion: 2` and
`completeness: "full" | "redacted"`. Its version is independent of database and legacy export
versions. `data` contains exactly one company and all scoped tables, preserving IDs, timestamps
and supported company settings. It excludes identity, sessions, memberships, roles, admission
records and device preferences. Only a full-completeness document can be prepared for import.

Shared preparation strictly validates fields and references, including company scope and current
member-to-person links. It rejects invalid data instead of repairing or remapping it. Export callers
must redact confidential values before document construction; the completeness marker does not
redact data. A redacted export cannot be restored as a full replacement.

The public entry point is `@capacitylens/shared/data/companyExport`: `buildCompanyExport`,
`serializeCompanyExport`, `parseCompanyExport` and `prepareCompanyImport`. Preparation receives explicit
server-owned `{ companyId, memberResourceLinks }` context and returns `{ data, imported }`, where
`imported` includes the company row. Export callers must supply an authorised, confidentially
projected dataset; the completeness marker grants no permission.

Settings uses this contract for import/export, including the disposable demo. Preview and apply go
through `POST /api/v1/import/preview` and `POST /api/v1/import`. Apply requires the live Owner and a single-use password
proof bound to the exact document, company and previewed revision. Inside the transaction it checks
the current revision and member links again, refuses scheduling IDs held by another company, then
replaces the company slice and supported settings atomically. It retains the destination company ID,
member links and durable planning mutation identities. A changed replacement clears pending
restoration groups, writes one audit row and advances the revision; an unchanged replacement does
none of these. Keep restoration cleanup in the same transaction as replacement, and do not route
prepared beta data through the legacy remapping writer.
