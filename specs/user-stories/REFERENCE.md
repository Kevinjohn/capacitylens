# Story reference

Stories describe user intent and the fields or controls a person encounters. The
[coverage matrix](COVERAGE.md) inventories current and retained capabilities.
[Decision gaps](GAPS.md) distinguishes documentation omissions from differences against the
agreed product. [decisions.md](../decisions.md) records the owner's product rules.

## Reading the catalogue

- **Current**: exposed in the product, subject to its role, configuration and feature conditions.
- **Hidden**: retained implementation with its ordinary entry point hidden.
- **Removed**: historical capability with no current product entry point.
- **Demo**: available only through a disposable demo launcher.
- **Operator**: hosting or recovery procedure outside the application UI.
- **Planned**: agreed target for which an ordinary product journey is absent.

Read status together with access and entry conditions. A Current story can include an unavailable
alternative, explicitly labelled as such. Status is source-reviewed availability, not a claim
that its journey was exercised in a browser. A retained story does not authorise new functionality.

The last full source review covered [f87a1c018](https://github.com/Kevinjohn/capacitylens/commit/f87a1c01856871be65527fee145585dc7a0a9567).
The previous refresh reviewed through [1badf4817](https://github.com/Kevinjohn/capacitylens/commit/1badf48173bd0cdf37ecb6f8d1a24517228ab389).
This refresh covers the [subsequent changes through c5cf9e785](https://github.com/Kevinjohn/capacitylens/compare/1badf48173bd0cdf37ecb6f8d1a24517228ab389...c5cf9e785faeda039fc37854e730c63a4b407dde)
across all 19 areas, including invitations, View as member, planning writes and installation.

## Reading the diagrams

**User flow** uses a plain-language Mermaid flowchart, which GitHub renders, to show what a person
does and sees. It shows the story's relevant path, not every internal check or a claim that a
browser journey was run. An unavailable user flow is explicitly labelled. See [the template](TEMPLATE.md#diagram-conventions) for maintenance rules.

## Roles and contexts

- Viewers read planning data. Editors, Admins and Owners can make ordinary planning changes.
- Owners and Admins manage access and anonymise individual resources. Only Owners manage private
  client/project identities, transfer ownership and perform whole-company import or anonymisation.
- Signed-in people can manage their own account. Confirmation, admission and membership may limit
  access to company screens. A schedulable resource is separate from an account or membership.
- View as member is read-only. Device display preferences and navigation do not grant write access.
- An installation serves one or more companies. An Owner creates another through the API, and anyone
  with more than one active membership switches company in the sidebar header. The disposable demo
  uses the real server and sign-in; changes survive refresh and reset on command restart.
- Feature switches can hide disciplines, placeholders, external parties, inline activity creation,
  Task and Overview. An absence caused by a configured switch is not a removed feature.

Source of role permissions: [shared permissions](../../packages/shared/src/domain/access.ts)
[company authorization](../../apps/backend/app/services/auth/authorization_service.ts) and each action's server
handler. A story's role label is descriptive; the server owns enforcement.

## Screens and source map

| Area          | Entry          | Source                                                                                    | Guide                                                   |
| ------------- | -------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Schedule      | `/`            | [Scheduler](../../apps/frontend/src/components/scheduler/SchedulerView.tsx)               | [Read the schedule](../docs/using/read-the-schedule.md) |
| Overview      | `/overview`    | [Overview](../../apps/frontend/src/components/capacity-overview/CapacityOverviewView.tsx) | [Overview](../docs/using/overview.md)                   |
| Resources     | `/resources`   | [Resources](../../apps/frontend/src/components/resources/ResourceList.tsx)                | [Resources](../docs/using/resources.md)                 |
| Disciplines   | `/disciplines` | [Disciplines](../../apps/frontend/src/components/disciplines/DisciplineList.tsx)          | [Disciplines](../docs/using/disciplines.md)             |
| Clients       | `/clients`     | [Clients](../../apps/frontend/src/components/clients/ClientList.tsx)                      | [Clients and projects](../docs/using/projects.md)       |
| Projects      | `/projects`    | [Projects](../../apps/frontend/src/components/projects/ProjectList.tsx)                   | [Clients and projects](../docs/using/projects.md)       |
| Activities    | `/activities`  | [Activities](../../apps/frontend/src/components/activities/ActivityList.tsx)              | [Activities](../docs/using/activities.md)               |
| Time off      | `/timeoff`     | [Time off](../../apps/frontend/src/components/time-off/TimeOffList.tsx)                   | [Time off](../docs/using/time-off.md)                   |
| Team & access | `/team`        | [Team](../../apps/frontend/src/components/team/TeamAccessView.tsx)                        | [Team and access](../docs/using/team-access.md)         |
| Settings      | `/settings`    | [Settings](../../apps/frontend/src/components/settings/SettingsView.tsx)                  | [Settings](../docs/using/settings.md)                   |
| Diagnostics   | `/diagnostics` | [Diagnostics](../../apps/frontend/src/components/diagnostics/DiagnosticsView.tsx)         | [Diagnostics](../docs/admin/diagnostics.md)             |
| Help          | `/help`        | [Help](../../apps/frontend/src/components/HelpView.tsx)                                   | [Help guide](../docs/using/help.md)                     |
| Account       | `/account`     | [Account](../../apps/frontend/src/components/account/AccountView.tsx)                     | [Account](../docs/using/account.md)                     |

The [auth provider](../../apps/frontend/src/auth/AuthProvider.tsx) routes setup and limited identity states.
The [app entry gate](../../apps/frontend/src/components/AppEntryGate.tsx) handles loading and company selection; the [sidebar](../../apps/frontend/src/components/AppSidebar.tsx) owns ordinary
navigation. Use the source-linked story for a form's exact fields, rather than repeating those
fields in this reference. English labels are in
[messages](../../packages/i18n/messages/en.json).

### Emailed account links

With mail configured, invitations arrive by email. Without it, an Owner or Admin can privately
share the single-use link displayed after creating or resending an invitation. The same browser
entry handles both. [InvitationAnswerService](../../apps/backend/app/services/admission/invitation_answer_service.ts)
checks management permission and returns the captured link only once. If issuance committed but
the link is unavailable, resend to replace it. The team directory cannot retrieve it.

| Fixed browser path | Preview and completion                                                                   | Story                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `/invitation`      | `POST /api/v1/invitations/preview` and `POST /api/v1/invitations/acceptance`             | [Check my invitation link](team/US-TEAM-04-accept-invitation.md) and [Create my account from an invitation](account/US-ACCOUNT-06-sign-up.md) |
| `/verify-email`    | `POST /api/v1/auth/email-verification/preview` and `PUT /api/v1/auth/email-verification` | [Confirm my email address](account/US-ACCOUNT-07-confirm-email.md)                                                                            |
| `/reset-password`  | `POST /api/v1/auth/password-reset/preview` and `PUT /api/v1/auth/password-reset`         | [Recover a forgotten password](account/US-ACCOUNT-03-password-reset.md)                                                                       |

The browser reads `#token=…` and sends the proof in the API request body. Older reset and
confirmation addresses with the proof in the path follow ordinary navigation rules.
The exact public [entry matchers](../../apps/frontend/src/auth/authEntryRoute.ts#L7) are shared with
the [browser router](../../apps/frontend/src/router.tsx#L176). The
[auth routes](../../apps/backend/start/routes/auth.ts) and
[invitation routes](../../apps/backend/start/routes/admission.ts) own the receiving API operations.
Preview checks the link without consuming it. Each completion story covers its own validation
and outcomes.

Invitation capture starts before the router records its initial location. The browser replaces
the current history entry with the same path and query and retains the latest invitation proof
in memory. During a pending or failed session check, the
[boot gate](../../apps/frontend/src/auth/AuthProvider.tsx#L333) takes replacement fragments. Both
invitation views use [the same link hook](../../apps/frontend/src/auth/useInvitationLink.ts#L36).
A replacement while mounted retires the previous view and its pending feedback. Navigating away
discards the retained proof when the invitation view unmounts. Signing out from the invitation
card can carry the latest link across the reload for signed-out acceptance. The reset and
confirmation forms read the fragment from the router location and remount when its token changes.

## Shared product boundaries

These apply across stories without repeating a technical checklist in every form:

- Planning is week-granularity; time tracking, budgets and mobile scheduling are non-goals.
- A project belongs to a client. Activities distinguish Project-specific, Internal and All projects.
  Only project-specific activities carry project/phase references; all-projects bookings may
  separately attribute work to a project.
- Working days, personal time off and company closures affect availability. Ignore working days
  never bypasses time off. Over-capacity means allocated is strictly greater than available.
- Archive and Restore change whether an item is active. Permanent anonymisation and import
  have no Undo. [Schedule history](#undo-and-redo) covers bookings and personal time off.

- Private client/project names are Owner-only; other members receive code names. Personal time-off
  notes are Owner/Admin-only. Editing unrelated fields must preserve hidden values.
- Ordinary writes refuse invalid supplied input. The planning cache supports a fresh read after a
  failure. [Decision gaps](GAPS.md#differences-requiring-reconciliation) records the current
  refusal and recovery limitations. Planning data stays in memory and the browser never
  automatically replays a write.
- Full replacement import accepts only this product's own full export, with preview and
  action-specific password confirmation. Identity and membership data are outside scheduling
  exports. Additive CSV or Excel import adds people, clients and projects after a server-side
  dry-run preview without replacing existing records.
- Deleting a discipline detaches its people. Deleting a phase detaches its activities. Neither
  operation puts the deleted item into the archive or creates a schedule history entry.

- Password sign-in is the only method. Sessions end after 14 idle days or 90 days after sign-in.
  Password change/reset ends every session, including the current one. New passwords are screened
  offline against common passwords, the full account email, email local parts of at least four
  Unicode characters and the product name. Sensitive
  company actions require their own password confirmation; it is not a generic freshness window.

For full rules and any departures, follow [decisions.md](../decisions.md). For runnable validation
use the existing tests and [testing guide](../docs/reference/how-it-is-tested.md).

### Signed-in requests

- The [router stack](../../apps/backend/start/kernel.ts) initializes authentication before the
  Masquerade package checks the route and member context. The package can refuse a write or
  sensitive operation before the handler runs. An admitted member view still has to pass
  the action's own checks.
- [API request limits](installation/US-INS-22-api-budgets.md) follow the real signed-in user
  even when a read uses the viewed member's permissions. Signed-out requests use the client
  address. Import, export, anonymisation and example data share their own budget.

- The [raw `web` guard](../../apps/backend/config/auth.ts) uses Account Kit's session guard.
  The effective guard can supply a viewed-as identity and context for member routes.
  Raw account handlers use the real sign-in and their own Account Kit operations.
- [`CurrentActorService.withActor`](../../apps/backend/app/services/auth/current_actor_service.ts#L81)
  gets the sign-in from `signIn.session.current()` and captures the effective context before opening
  `accountKit.authentication.withCurrent`. The Kit checks the session under the account lock.
  The product requires a session ID, checks confirmed admission for ordinary company access,
  and verifies that any view-as context belongs to the same real actor. Calls from explicitly
  limited paths skip the confirmed-admission check. The action still checks live permissions.
- [`AuthProvider`](../../apps/frontend/src/auth/AuthProvider.tsx) runs one session-status query and
  calls [`fetchBootstrapAuthStatus`](../../apps/frontend/src/auth/fetchAuthStatus.ts#L59) for
  `GET /api/v1/bootstrap` at boot and on later rechecks. Only cold boot seeds the company directory;
  visible-tab session polling runs every five minutes only while a company is open, with additional
  checks on visibility return and window focus. Background polling and reconnect checks are off.
  [`BootstrapService.read`](../../apps/backend/app/services/auth/bootstrap_service.ts#L90) returns
  signed-out options for an invalid session, or checks session gates and the enterable directory in
  one limited actor transaction when view-as is inactive. An active view-as returns its status
  separately, after which the browser parses the real actor and validates the target projection.
  Scope changes discard stale replies. Automatic rechecks keep the last verified snapshot on error;
  boot and explicit verification report failure and offer a retry. Sign-out or confirmed session
  loss clears scoped reads and planning state.
- Account controllers delegate open sign-up, password changes, reset completion, email confirmation,
  invitation acceptance and account deletion to
  [`AccountRequestService`](../../apps/backend/app/services/account_kit/account_request_service.ts).
  It translates the relevant Kit refusals into product exceptions. The server middleware stack
  applies security headers before CORS and Origin Guard ([server stack](../../apps/backend/start/kernel.ts#L25)). The shared browser error map displays
  the relevant account request rejection for invalid admission transitions, previously recorded
  invitation evidence or a changed bootstrap approval. A committed outcome remains
  distinct from a refusal before commit; the story for each action covers its recovery.
- An Owner or Admin can [sign a member out everywhere](team/US-TEAM-12-sign-out-member-sessions.md).
  The [member mutation](../../apps/backend/app/services/membership/member_mutation_service.ts)
  checks live management authority in every company the target belongs to and revokes the target's
  sessions with its audit entry in one transaction. Their planning streams close when it commits.
  Suspending an active member follows the same rule. The menu offers the sign-out for another
  manageable active or suspended member. The caller and Owner are ineligible, and View as member
  cannot perform the action. The directory cannot confirm session state, so an interrupted response
  warns that a second sign-out ends new sessions too.
- After an interrupted [ownership transfer](settings/US-SET-18-ownership-transfer.md), the caller
  can check the roles in **Members** even if the transfer tab disappears after access refreshes.

### Account admission

[The account boundary](../docs/decisions/account-boundary.md) describes ownership.
[Package callbacks](../../apps/backend/providers/package_callbacks_provider.ts#L52) register the
Account Kit user adapter and registration fields. On invitation acceptance the Account Admission
wrapper records evidence and, when the inviter still qualifies to approve, the inviter's approval; the Access Control callback creates a membership for a scoped invitation even when that approval cannot be recorded,
and CapacityLens records the resulting audit and planning revision. These effects share the Kit's
acceptance transaction. The bootstrap command records an approval for the recipient with its
unscoped invitation. Acceptance attaches that approval and creates no membership. Creating the
first company assigns Owner after the admission and installation checks.

- The [applicant request](../../apps/backend/app/controllers/admission_requests_controller.ts) uses
  the raw current session with Account Admission. The [limited access screen](../../apps/frontend/src/auth/AccessScreens.tsx)
  presents the applicable domain or approval state. A request updates approval state and
  prompts a fresh session check.
- The [manager list and decisions](../../apps/backend/start/routes/admission.ts#L49) use the
  effective guard with admitted access, so both require the confirmed address and admission the Team
  read requires. The sensitive list answers at most 25 requests per status.
  `AdmissionDecisionService.listRequests` reads up to ten package pages per request, asking only for
  the rows it has room for, and filters them by email for search. A page can be short or empty while
  a cursor follows. The package callbacks check live invitation authority in the named company, and
  leave out people who belong only to other companies, inside each page's transaction. A decision uses the validated target and decision, with the package's
  own admission check and the host's live role and target restrictions.
  [`AdmissionDecisionService.decide`](../../apps/backend/app/services/admission/admission_decision_service.ts#L72)
  checks decision authority before looking up the target. Without authority, real and unknown
  account IDs both receive 403; an authorised manager still receives 404 for a missing account.
- An Owner or Admin's approval
  [grants the membership](../../apps/backend/app/services/membership/admission_membership_service.ts#L62)
  in the approval's transaction, unless no company exists or any membership row exists. If the grant
  fails, the approval is not saved. An operator approval grants no membership; the admitted identity
  completes the explicit join step.
- An admitted identity without a membership in the existing company can
  [join explicitly](../../apps/backend/app/services/membership/admission_membership_service.ts#L38).
  The role comes from valid invitation evidence or defaults to Viewer. A suspended membership
  needs restoration and the first company uses its own setup journey.
- The hosting operator can [approve an existing account](installation/US-INS-09-approve-admission.md) by email
  with `admission:approve`. Invitation evidence is optional, so `admission:grant-invitation` is
  disabled. Confirmed email and the configured domain restriction still apply before an active
  member can enter or an admitted person can join.

### Planning reads and writes

1. [The browser transport](../../apps/frontend/src/data/planning/planningTransport.ts) sends the company
   and, for a conditional read, `ifRevision`. [PlanningService.readPlanning](../../apps/backend/app/services/planning_service.ts#L116)
   resolves access, revision, company date and dismissal state in one transaction. A matching
   revision returns `unchanged` without the rows. A full read projects active rows for the role,
   calculates Getting started and checks example-data eligibility against the unfiltered records.
   The browser calculates capacity from confirmed data and the company date.
2. [Planning actions](../../apps/frontend/src/store/planningActions.ts) can stop before sending a
   no-op or blocked action. [The session sender](../../apps/frontend/src/store/slices/planningSessionSlice.ts#L150)
   refuses suspended writes. [The cache](../../apps/frontend/src/data/planning/planningCache.ts#L693)
   checks context and readiness, gives each intent a mutation UUID and queues additional eligible
   writes in order. It records the current revision at dispatch, to check the reply, and chains the returned row
   timestamp into matching queued edits. The [pending overlay](../../apps/frontend/src/components/scheduler/pendingVisualOverlay.ts)
   applies eligible booking changes in order without changing confirmed capacity.
3. [PlanningMutationsController.store](../../apps/backend/app/controllers/planning_mutations_controller.ts#L19)
   validates before entering the [actor transaction](#signed-in-requests).
   [PlanningService.mutatePlanning](../../apps/backend/app/services/planning_service.ts#L190)
   checks the live write grant and mutation ID, reads the required rows and dispatches the intent.
   Single-row operations can compare `expectedUpdatedAt` with the stored timestamp. The company
   revision is neither sent nor a write lock. An empty change is refused. A change advances the revision,
   records the mutation ID, projects the changes and writes the audit entry in the transaction.
   The receipt includes the mutation ID, revision and projected changes, plus any archive impact or
   save advisory. A failed transaction leaves no partial change.
4. [acceptReceipt](../../apps/frontend/src/data/planning/planningCache.ts#L490) checks ownership and
   the acknowledgement. A contiguous receipt without a company update applies directly while the
   company date is current. Otherwise the cache refreshes, applying the changes first only on a
   matching revision. A failed follow-up read does not reverse the commit. The user must reconcile
   before making further changes. Eligible receipts can update the browser’s schedule history.
5. [Failure handling](../../apps/frontend/src/data/planning/planningCache.ts#L593) drops scope on 401.
   An ordinary 403 keeps the rows and reports the refusal. Stale edits reject queued writes and
   refresh. An ordinary 409 follows this path except for a changed View as member context. A reused
   mutation ID, invalid acknowledgement, timeout, lost response or server failure can leave the
   outcome uncertain. The cache reads again and asks the person to check before trying again.
   It never automatically repeats an uncertain write.

[Revision events](../../apps/frontend/src/data/planning/planningEvents.ts) carry revision numbers,
not records. When the current company is behind, a ready cache makes a fresh, quiet read. A busy
cache waits for readiness. There is no stream during View as member or without EventSource.
[Session revalidation](../../apps/frontend/src/store/slices/planningSessionSlice.ts#L233) can still
trigger a quiet revision check, throttled to one every 30 seconds. Panning uses the local rows.
See [browser ownership](../docs/reference/architecture.md#browser-ownership) and
[planning notices](../../apps/frontend/src/data/planning/planningNotices.ts).

### Undo and Redo

The [toolbar buttons](toolbar/US-TBR-06-undo-redo-buttons.md) and
[keyboard shortcuts](toolbar/US-TBR-07-undo-redo-keyboard.md) share an in-memory client-side
schedule undo stack (`MAX_SCHEDULE_HISTORY = 10`) in
[`scheduleHistory.ts`](../../apps/frontend/src/data/planning/scheduleHistory.ts). It covers reversible
allocation and time-off changes and sends ordinary typed `POST /planning/mutations` intents to step
back or forward. Each step is one intent, which the server commits or refuses as a whole. Putting
deleted rows back uses `allocation.restoreGroup` or `timeOff.restoreGroup`, which keep each row's ID
and skip the start-day check for new bookings. Updates and deletes name the current timestamp of
every row they change, so several steps can follow one another on one row, and the server refuses a
step when a teammate has changed any of its rows since the page read them. A step holds only what the
page could see: a time-off note hidden from an Editor is not restored. Reloading the
page, switching companies, signing out, or observing a remote revision advance clears the session
stack. So does a change outside the schedule that alters or hides bookings or time off, or archives a
person, project or activity. Non-schedule catalogue, resource, discipline, phase and
closure deletes are permanent and are not placed on the undo stack.

### Management lists

[The product decision](../decisions.md#product) sets 25 rows per page, independent sections,
search that returns to the first page, and a stable domain order. Planning lists paginate the
role-projected data in the browser. Shared [client list state](../../apps/frontend/src/components/common/useClientPagedList.ts)
shows search above 10 rows or while a search is active, and filters before slicing. The
[numbered footer](../../apps/frontend/src/components/common/ListPagination.tsx) hides when the
filtered results fit on one page. Archive lists use the dedicated read below.
Team access lists query the server for each scope and search. The [member management story](settings/US-SET-10-member-management.md)
covers the member directory and the independent numbered member and invitation lists.
See [Find a company member](team/US-TEAM-17-browse-members.md) and
[Find an outstanding invitation](team/US-TEAM-18-browse-invitations.md).
[Audit log](team/US-TEAM-19-audit-log.md) is read-only for the active Owner outside View as member.
It loads older activity in batches of 25, using a cursor and no search.
[Admission requests](team/US-TEAM-16-review-admission-requests.md) use cursor navigation. See [decision gaps](GAPS.md#further-behaviour-to-reconcile) for exceptions to the
standing pagination decision.

### Archived records

- [The archive recovery query](../../apps/frontend/src/hooks/useArchiveRecovery.ts) calls the sensitive
  company archive read (`GET /api/v1/companies/:companyId/planning/archive`) for every role that
  holds `planning:write` (Owner, Admin and Editor) when the selected company has a ready projection
  and the resolved actor and effective actor both match the signed-in person. Viewers and View as
  member have no archive section. All writer roles hide the rows during a planning write and
  display a query failure inline. Inside the transaction,
  [`readArchiveRecovery`](../../apps/backend/app/services/planning_service.ts#L174) requires write
  access and calls [`archiveRecovery`](../../packages/shared/src/domain/lifecycle/archiveRecovery.ts#L38)
  to return role-projected rows: Editors receive identity and parent labels only, while Owners and
  Admins (`members:manage`) also receive each resource's job title as `detail`.
- [The archived list](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx) makes
  **Archived** available on each page with rows to recover. The page starts on **Active**. An
  archived parent link selects **Archived** and opens the page containing the parent. The view
  offers **Restore** on directly archived rows and **Anonymise** on directly archived resources
  when the reader holds `resources:anonymise`.
  [Lifecycle operations](../../apps/frontend/src/hooks/useLifecycleOperations.ts) send a typed write
  and invalidate inactive reads after the sender resolves, including a local no-op. A Restore normally has no timestamp to send because the archived row is absent from the active data.
  See [the lifecycle version gap](GAPS.md#further-behaviour-to-reconcile). A rejected
  send reaches the lifecycle caller's error notice. The ordinary Activities list sends an archive intent outside schedule history. The changed revision refreshes its archive query.

### Company setting writes

[`useSettingsViewModel.updateSetting`](../../apps/frontend/src/components/settings/useSettingsViewModel.ts)
passes a patch to `updateCompany` for the active company. The
[Company name field](../../apps/frontend/src/components/settings/SettingsCompanySections.tsx)
uses this path for Editors and higher; Viewers see read-only text. Name validation and
normalisation match company setup, and a failed request preserves the draft. The store stops read-only writes and
rejects invalid working days. `buildSettingsUpdate` limits the patch and omits no-op intents.
[`SettingsIntentService.update`](../../apps/backend/app/services/planning/handlers/settings_intent_service.ts)
owns the handler in the [shared write trace](#planning-reads-and-writes). It checks the extra
permission for Overview access and refuses changing established calendar fields. A successful
change reconciles the projected receipt as described above.

### Operator actions

- [Verify and hand over](installation/US-INS-27-verify-and-hand-over.md) covers the restart, recovery and ownership checks before team use.
- For an incident, [trace the reported request](installation/US-INS-21-trace-request.md)
  or [check the applicable request budget](installation/US-INS-22-api-budgets.md).
- [Roll back a supported release](installation/US-INS-23-roll-back-release.md) distinguishes
  an unchanged database from one that requires a verified pre-upgrade copy.
- [Install one agency instance](installation/US-INS-01-install-one-agency.md) covers native startup and first Owner setup.
  [Verify a release archive](installation/US-INS-25-verify-linux-release.md) covers the pre-built Linux option.
  [Install with Compose](installation/US-INS-26-compose-installation.md) uses the same browser setup.
- [Upgrade a supported installation](installation/US-INS-04-upgrade-release.md) covers pending migrations
  in a compatible release family. [Restore beta planning into a fresh installation](installation/US-INS-03-restore-beta-planning.md)
  covers a full planning export, fresh destination, preview and import, verification and team access.
- [Monitor service and backup health](installation/US-INS-02-monitor-service-and-backups.md) covers
  public health probes and checks of stored bundles. Use [Create and verify a recovery bundle](installation/US-INS-05-create-backup.md),
  [Stage and restore a verified database bundle](installation/US-INS-06-restore-backup.md) and
  [Prune old backup bundles](installation/US-INS-11-prune-backups.md) for the corresponding operator commands.
- [Recover a locked-out sole Owner password](installation/US-INS-07-recover-owner-password.md),
  [Recover first-company setup](installation/US-INS-08-recover-first-company.md) and
  [Approve an account from the operator command](installation/US-INS-09-approve-admission.md)
  cover different account and installation recovery points.
- [Replace a disposable installation](installation/US-INS-10-reset-disposable-installation.md)
  covers the non-production reset command, verified archive and fresh destination.
- [Recover an unfinished setup](installation/US-INS-24-recover-bootstrap.md) covers replacing a link
  and cancelling only its waiting approval.
- [Issue an operator invitation](installation/US-INS-19-issue-operator-invitation.md)
  covers the server-side account invitation, with optional company membership on acceptance.
  It leaves admission approval to the existing approval paths.
- [Prune expired account records](installation/US-INS-16-prune-expired-account-records.md)
  covers the bounded operator sweep. [Diagnose account and membership configuration](installation/US-INS-17-check-account-configuration.md)
  covers account and membership diagnostics. [Check View as member route coverage](installation/US-INS-18-check-view-as-route-coverage.md)
  covers the route middleware report.
- For a server-side **View as member** investigation, [list active modes](installation/US-INS-13-list-active-view-as-modes.md),
  [stop selected modes](installation/US-INS-14-stop-view-as-modes.md), or
  [prune expired modes and retained audit events](installation/US-INS-15-prune-view-as-modes.md).
- [Benchmark planning on a scratch database](installation/US-INS-12-benchmark-planning.md)
  covers disposable planning fixtures and timings for maintainers.
- [Explore disposable demo data](data/US-DAT-06-seed-and-no-reseed.md) uses the development launcher or disposable container mode.
- [Find room for another day of work](data/US-DAT-10-demo-capacity.md) compares project bookings
  with availability across all work in the seeded studio.
- [Prepare a populated demo for list captures](data/US-DAT-09-demo-capture.md) adds planning
  and Team access records before the same launcher starts the servers.
- [Configure trusted proxy networking](installation/US-INS-20-configure-trusted-proxy.md)
  covers the trust modes, private listener and health check through the public edge.
- Registered Account Kit maintainer tooling includes `account-kit:openapi` for the package's API description,
  `account-kit:retirement-impact` for reviewing package schema retirement, and `account-kit:setup`
  for package migration setup. CapacityLens installations use the shipped migrations and the
  [installation instructions](installation/US-INS-01-install-one-agency.md).
  See [command registration](../../apps/backend/adonisrc.ts#L29).
