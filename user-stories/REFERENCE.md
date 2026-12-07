# Story reference

Stories describe user intent and the fields or controls a person encounters. The
[coverage matrix](COVERAGE.md) inventories current and retained capabilities.
[Decision gaps](GAPS.md) distinguishes documentation omissions from differences against the
agreed product. [DECISIONS.md](../DECISIONS.md) records the owner's product rules.

## Reading the catalogue

- **Current**: exposed in the product, subject to its role, configuration and feature conditions.
- **Hidden**: retained implementation with its ordinary entry point hidden.
- **Removed**: historical capability with no current product entry point.
- **Demo**: available only through the disposable demo command.
- **Operator**: hosting or recovery procedure outside the application UI.
- **Planned**: agreed target for which an ordinary product journey is absent.

Read status together with access and entry conditions. A Current story can include an unavailable
alternative, explicitly labelled as such. Status is source-reviewed availability, not a claim
that its journey was exercised in a browser. A retained story does not authorise new functionality.
The reviewed source is [9728a6c59f60f0178e69aeab64dd617f1ab51b56](https://github.com/Kevinjohn/capacitylens/commit/9728a6c59f60f0178e69aeab64dd617f1ab51b56). This refresh reconciles changes since the [previously reviewed source](https://github.com/Kevinjohn/capacitylens/commit/96d388c19d9a996605206578663b1d7c319accf9), using the prior review for flows whose source and controlling contracts still agree.

## Reading the diagrams

Both diagrams render from Mermaid in GitHub. **User flow** uses plain-language flowcharts to show what a person does and sees.
**Code flow** uses Mermaid to show the relevant components, functions, state and service calls.
Code references below each diagram link to the implementation used to trace it. Diagrams show
the story's relevant path, not every internal check or a claim that a browser journey was run.
An unavailable user flow is explicitly labelled; its code diagram distinguishes retained code
from missing controls. See [the template](TEMPLATE.md#diagram-conventions) for maintenance rules.

## Roles and contexts

- Viewers read planning data. Editors, Admins and Owners can make ordinary planning changes.
- Owners and Admins manage access and anonymise individual resources. Only Owners manage private
  client/project identities, transfer ownership and perform whole-company import or anonymisation.
- Signed-in people can manage their own account. Confirmation, admission and membership may limit
  access to company screens. A schedulable resource is separate from an account or membership.
- View as member is read-only. Device display preferences and navigation do not grant write access.
- The product serves one company. The disposable demo uses the real server and sign-in; changes
  survive refresh and reset on command restart.
- Feature switches can hide disciplines, placeholders, external parties, inline activity creation,
  Task and Overview. An absence caused by a configured switch is not a removed feature.

Source of role permissions: [shared permissions](../packages/shared/src/domain/access.ts)
[company authorization](../apps/backend/app/services/auth/authorization_service.ts) and each action's server
handler. A story's role label is descriptive; the server owns enforcement.

## Screens and source map

| Area          | Entry          | Source                                                                                 | Guide                                                       |
| ------------- | -------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Schedule      | `/`            | [Scheduler](../apps/frontend/src/components/scheduler/SchedulerView.tsx)               | [Read the schedule](../docs-src/using/read-the-schedule.md) |
| Overview      | `/overview`    | [Overview](../apps/frontend/src/components/capacity-overview/CapacityOverviewView.tsx) | [Overview](../docs-src/using/overview.md)                   |
| Resources     | `/resources`   | [Resources](../apps/frontend/src/components/resources/ResourceList.tsx)                | [Resources](../docs-src/using/resources.md)                 |
| Disciplines   | `/disciplines` | [Disciplines](../apps/frontend/src/components/disciplines/DisciplineList.tsx)          | [Disciplines](../docs-src/using/disciplines.md)             |
| Clients       | `/clients`     | [Clients](../apps/frontend/src/components/clients/ClientList.tsx)                      | [Clients and projects](../docs-src/using/projects.md)       |
| Projects      | `/projects`    | [Projects](../apps/frontend/src/components/projects/ProjectList.tsx)                   | [Clients and projects](../docs-src/using/projects.md)       |
| Activities    | `/activities`  | [Activities](../apps/frontend/src/components/activities/ActivityList.tsx)              | [Activities](../docs-src/using/activities.md)               |
| Time off      | `/timeoff`     | [Time off](../apps/frontend/src/components/time-off/TimeOffList.tsx)                   | [Time off](../docs-src/using/time-off.md)                   |
| Team & access | `/team`        | [Team](../apps/frontend/src/components/team/TeamAccessView.tsx)                        | [Team and access](../docs-src/using/team-access.md)         |
| Settings      | `/settings`    | [Settings](../apps/frontend/src/components/settings/SettingsView.tsx)                  | [Settings](../docs-src/using/settings.md)                   |
| Diagnostics   | `/diagnostics` | [Diagnostics](../apps/frontend/src/components/diagnostics/DiagnosticsView.tsx)         | [Diagnostics](../docs-src/admin/diagnostics.md)             |
| Help          | `/help`        | [Help](../apps/frontend/src/components/HelpView.tsx)                                   | [Help guide](../docs-src/using/help.md)                     |
| Account       | `/account`     | [Account](../apps/frontend/src/components/account/AccountView.tsx)                     | [Account](../docs-src/using/account.md)                     |

The [auth provider](../apps/frontend/src/auth/AuthProvider.tsx) routes setup and limited identity states.
The [app entry gate](../apps/frontend/src/components/AppEntryGate.tsx) handles loading and company selection; the [sidebar](../apps/frontend/src/components/AppSidebar.tsx) owns ordinary
navigation. Use the source-linked story for a form's exact fields, rather than repeating those
fields in this reference. English labels are in
[messages](../apps/frontend/messages/en.json).

### Emailed account links

| Fixed browser path | Preview and completion                                                                   | Story                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `/invitation`      | `POST /api/v1/invitations/preview` and `POST /api/v1/invitations/acceptance`             | [Check my invitation link](team/US-TEAM-04-accept-invitation.md) and [Create my account from an invitation](account/US-ACCOUNT-06-sign-up.md) |
| `/verify-email`    | `POST /api/v1/auth/email-verification/preview` and `PUT /api/v1/auth/email-verification` | [Confirm my email address](account/US-ACCOUNT-07-confirm-email.md)                                                                            |
| `/reset-password`  | `POST /api/v1/auth/password-reset/preview` and `PUT /api/v1/auth/password-reset`         | [Recover a forgotten password](account/US-ACCOUNT-03-password-reset.md)                                                                       |

The browser reads `#token=…` and sends the proof in the API request body. Older reset and
confirmation addresses with the proof in the path follow ordinary navigation rules.
The exact public [entry matchers](../apps/frontend/src/auth/authEntryRoute.ts#L7) are shared with
the [browser router](../apps/frontend/src/router.tsx#L161). The
[auth routes](../apps/backend/start/routes/auth.ts) and
[invitation routes](../apps/backend/start/routes/admission.ts) own the receiving API operations.
Preview checks the link without consuming it. Each completion story traces its own validation
and mutation.

Invitation capture starts before the router records its initial location. The browser replaces
the current history entry with the same path and query and retains the latest invitation proof
in memory. During a pending or failed session check, the
[boot gate](../apps/frontend/src/auth/AuthProvider.tsx#L329) takes replacement fragments. Both
invitation views use [the same link hook](../apps/frontend/src/auth/useInvitationLink.ts#L36).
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
- Resource and catalogue archive/restore differ from permanent anonymisation. The server holds
  Undo/Redo for the current page, sign-in and last writer. Each entry lasts two hours; Undo starts
  a fresh lifetime for its Redo entry. Import and erasure cannot be undone.
- Private client/project names are Owner-only; other members receive code names. Personal time-off
  notes are Owner/Admin-only. Editing unrelated fields must preserve hidden values.
- Ordinary writes refuse invalid supplied input. The planning cache supports a fresh read after a
  failure. [Decision gaps](GAPS.md#differences-requiring-reconciliation) records the current
  refusal and recovery limitations. Planning data stays in memory and the browser never
  automatically replays a write.
- Import accepts only this product's own full export, with preview and action-specific password
  confirmation. Identity and membership data are outside scheduling exports.
- Changes to privacy, code name or activity kind can clear saved deleted-item recovery data.
  Confirmations show the affected count; cancellation preserves the draft and data.
- Password sign-in is the only method. Sessions end after 14 idle days or 90 days after sign-in.
  Password change/reset ends every session, including the current one. New passwords are screened
  offline against common passwords, the full account email, email local parts of at least four
  Unicode characters and the product name. Sensitive
  company actions require their own password confirmation; it is not a generic freshness window.

For full rules and any departures, follow [DECISIONS.md](../DECISIONS.md). For runnable validation
use the existing tests and [testing guide](../docs-src/reference/how-it-is-tested.md).

### Signed-in requests

- The [raw `web` guard](../apps/backend/config/auth.ts) uses Account Kit's session guard.
  The effective guard can supply a viewed-as identity and context for member routes.
  Raw account handlers use the real sign-in and their own Account Kit operations.
- [`CurrentActorService.withActor`](../apps/backend/app/services/auth/current_actor_service.ts#L81)
  gets the sign-in from `signIn.session.current()` and captures the effective context before opening
  `accountKit.authentication.withCurrent`. The Kit checks the session under the account lock.
  The product requires a session ID, checks confirmed admission for ordinary company access,
  and verifies that any view-as context belongs to the same real actor. Calls from explicitly
  limited paths skip the confirmed-admission check. The action still checks live permissions.
- [`AuthProvider`](../apps/frontend/src/auth/AuthProvider.tsx) runs one session-status query and
  calls [`fetchBootstrapAuthStatus`](../apps/frontend/src/auth/fetchAuthStatus.ts#L105) for
  `GET /api/v1/bootstrap` at boot and on later rechecks. Only cold boot seeds the company directory;
  visible-tab session polling runs every five minutes only while a company is open, with additional
  checks on visibility return and window focus. Background polling and reconnect checks are off.
  [`BootstrapService.read`](../apps/backend/app/services/auth/bootstrap_service.ts#L90) returns
  signed-out options for an invalid session, or checks session gates and the enterable directory in
  one limited actor transaction when view-as is inactive. An active view-as returns its status
  separately, after which the browser parses the real actor and validates the target projection.
  Scope changes discard stale replies. Automatic rechecks keep the last verified snapshot on error;
  boot and explicit verification report failure and offer a retry. Sign-out or confirmed session
  loss clears scoped reads and planning state.
- Account controllers delegate open sign-up, password changes, reset completion, email confirmation,
  invitation acceptance and account deletion to
  [`AccountRequestService`](../apps/backend/app/services/account_kit/account_request_service.ts).
  It translates the relevant Kit refusals into product exceptions. The server middleware stack
  applies security headers before CORS and Origin Guard ([server stack](../apps/backend/start/kernel.ts#L25)). The shared browser error map displays
  the relevant account request rejection for invalid admission transitions, previously recorded
  invitation evidence or a changed bootstrap approval. A committed outcome remains
  distinct from a refusal before commit; the story for each action traces its recovery.
- An Owner or Admin can [sign a member out everywhere](team/US-TEAM-12-sign-out-member-sessions.md).
  The [member mutation](../apps/backend/app/services/membership/member_mutation_service.ts)
  checks live management authority and revokes the target's sessions with its audit entry in one
  transaction. The menu offers it for another manageable active or suspended member. The caller
  and Owner are ineligible, and View as member cannot perform the action.

### Account admission

[The account boundary](../docs-src/decisions/account-boundary.md) describes ownership.
[Package callbacks](../apps/backend/providers/package_callbacks_provider.ts#L47) register the
Account Kit user adapter and registration fields. On invitation acceptance the Account Admission
wrapper records evidence and, when the inviter still qualifies to approve, the inviter's approval; the Access Control callback creates a membership for a scoped invitation even when that approval cannot be recorded,
and CapacityLens records the resulting audit and planning revision. These effects share the Kit's
acceptance transaction. The bootstrap command records an approval for the recipient with its
unscoped invitation. Acceptance attaches that approval and creates no membership. Creating the
first company assigns Owner after the admission and installation checks.

- The [applicant request](../apps/backend/app/controllers/admission_requests_controller.ts) uses
  the raw current session with Account Admission. The [limited access screen](../apps/frontend/src/auth/AccessScreens.tsx)
  presents the applicable domain or approval state. A request updates approval state and
  prompts a fresh session check.
- The [manager list and decisions](../apps/backend/start/routes/admission.ts#L36) use the limited
  effective guard. Listing is sensitive, and the package callback checks live invitation
  authority and admission. A decision uses the validated target and decision, with the package's
  own admission check and the host's live role and target restrictions.
  [`AdmissionDecisionService.decide`](../apps/backend/app/services/admission/admission_decision_service.ts#L51)
  checks decision authority before looking up the target. Without authority, real and unknown
  account IDs both receive 403; an authorised manager still receives 404 for a missing account.
- An Owner or Admin's approval
  [grants the membership](../apps/backend/app/services/membership/admission_membership_service.ts#L62)
  after the decision commits, unless no company exists, admission still refuses the person or any
  membership row exists. If that grant fails the approval stands, and the person's next session read
  [retries it](../apps/backend/app/services/membership/admission_membership_service.ts#L78) with
  the approver from the admission record. An operator approval or a deleted approver does not
  trigger this automatic grant; the admitted identity completes the explicit join step.
- An admitted identity without a membership in the existing company can
  [join explicitly](../apps/backend/app/services/membership/admission_membership_service.ts#L39).
  The role comes from valid invitation evidence or defaults to Viewer. A suspended membership
  needs restoration and the first company uses its own setup journey.
- The hosting operator can [approve an existing account](../docs-src/sign-in/index.md) by email
  with `admission:approve`. Invitation evidence is optional, so `admission:grant-invitation` is
  disabled. Confirmed email and the configured domain restriction still apply before an active
  member can enter or an admitted person can join.

### Planning reads and writes

1. [`planningTransport`](../apps/frontend/src/data/planning/planningTransport.ts) sends a typed
   company read with the page history ID and, when available, the revision already held.
   [`PlanningService.readPlanning`](../apps/backend/app/services/planning_service.ts#L144) checks
   access and reads revision, company Today and history on one transaction handle. A matching
   revision returns `content: 'unchanged'` with that metadata. It still reads the company time
   zone to calculate Today. A full read returns role-projected rows. The browser calculates capacity from the confirmed rows and server Today.
2. [`sendPlanningIntent`](../apps/frontend/src/store/slices/planningSessionSlice.ts) passes a
   meaningful intent to the cache. A local no-op sends nothing. Create actions can return
   `blocked` for read-only access and leave the form open. Separately, the sender or cache can
   throw before transport if writes are suspended, a write is pending or the planning state
   is unavailable for a new change. The cache supplies the captured
   company revision, page history ID and a new mutation UUID. Supporting edit forms send the
   opening row timestamp as `expectedUpdatedAt`. [The allocation edit gap](GAPS.md#differences-requiring-reconciliation)
   records the exception. An eligible single-allocation create, update, reassign or delete
   [draws a pending overlay](../apps/frontend/src/components/scheduler/pendingVisualOverlay.ts).
   It changes neither confirmed rows nor capacity.
3. [`PlanningMutationsController.store`](../apps/backend/app/controllers/planning_mutations_controller.ts#L19)
   validates and delegates in [the actor's transaction](#signed-in-requests). The
   [commit path](../apps/backend/app/services/planning_service.ts#L255) checks the live grant,
   mutation ID and base revision. It dispatches the intent and then writes the new revision,
   commitment marker, audit and history. An accepted operation returns its projected changes
   and operation-specific results. Refusals before commit leave the transaction unchanged.
4. [`acceptReceipt`](../apps/frontend/src/data/planning/planningCache.ts#L519) validates the receipt.
   For the current context, a contiguous revision with returned history, no company-row upsert
   and a still-current company date applies rows and history together and restores ready state
   without another read. It aborts an older read before advancing the cache. Other accepted
   receipts use the fallback read, applying rows first only on a matching base. That read can
   return unchanged metadata. If it fails, the acknowledged write stays committed and the valid
   receipt can still resolve to the form, which may close. The cache shows the read problem
   and holds further writes until it reconciles. Both receipt paths recompute any held Getting
   Started steps and retire example-data availability when user content is present.
5. A stale revision or another ordinary 409 records refusal and refreshes. Reconciliation can
   clear the refusal without a visible notice. A 401 drops planning scope and rechecks sign-in.
   A 403 alone preserves cached rows and history. A
   [complete company-directory read](../apps/frontend/src/auth/useCompanySummaries.ts#L163)
   can separately drop the active company if access is gone. A duplicate commitment ID, invalid
   receipt, timeout, network or server failure can leave the result unknown. The cache starts a
   read with a new history ID and asks the person to check the change. The two attempts in
   [restoration consent](#restoration-consent) start with a known refusal and require explicit
   consent.

See [the architecture state table](../docs-src/reference/architecture.md#browser-ownership) for
the phase names. [`readPlanningProblem`](../apps/frontend/src/data/planning/planningNotices.ts#L29)
maps read errors, permission refusals and unconfirmed writes to the shell. A read with HTTP 403
currently takes the refusal message. The ready cache can revalidate quietly after a successful
session check, limited to one planning read every 30 seconds. Changing the visible span or panning
uses the current browser data.

### Undo and Redo

The [toolbar buttons](toolbar/US-TBR-06-undo-redo-buttons.md) and
[keyboard shortcuts](toolbar/US-TBR-07-undo-redo-keyboard.md) use the same server history.
[`PlanningHistoryService`](../apps/backend/app/services/planning/planning_history_service.ts)
requires the current company revision, page, sign-in and actor. It silently omits entries at least
two hours old, entries without a valid commit time, and any entries beneath an unusable step.
A new change does not extend older entries. An accepted Undo creates a newly timed Redo entry;
an accepted Redo likewise creates a newly timed Undo entry. A reload, another writer or a write
with an unknown outcome can end this page's history. The browser displays the availability from
server reads and receipts; it has no local expiry countdown or history-list page.

### Restoration consent

A qualifying change to an existing client/project's privacy or code name, or to an activity kind,
checks the number of restorable items in the same transaction. When consent is needed, the first
attempt rolls back and the [cache opens the prompt](../apps/frontend/src/data/planning/planningCache.ts#L419).
**Cancel** keeps the draft and recovery data. **Save change** resends the same mutation ID with the
confirmed count. [The server](../apps/backend/app/services/planning_service.ts#L323) checks the
current grant, revision and count. A stale count refuses. An accepted change clears the recovery
groups and ends previous history in the commit.

### Archived records

- [The archive recovery query](../apps/frontend/src/hooks/useArchiveRecovery.ts) calls the sensitive
  company archive read (`GET /api/v1/companies/:companyId/planning/archive`) for every role that
  holds `planning:write` (Owner, Admin and Editor). Viewers and View as member have no archive
  section. Inside the transaction,
  [`readArchiveRecovery`](../apps/backend/app/services/planning_service.ts#L220) requires write
  access and calls [`archiveRecovery`](../packages/shared/src/domain/lifecycle/archiveRecovery.ts#L31)
  to return role-projected rows: Editors receive identity and parent labels only, while Owners and
  Admins (`members:manage`) also receive each resource's job title as `detail`. A read failure is
  shown inline.
- [The archived list](../apps/frontend/src/components/common/ArchivedEntitySection.tsx) renders the
  returned rows, with a Restore action for an archived row, ancestor links where applicable, and an
  Anonymise action on directly archived resources when the reader holds `resources:anonymise`.
  [Lifecycle operations](../apps/frontend/src/hooks/useLifecycleOperations.ts) send a typed write
  and invalidate inactive reads after the sender resolves, including a local no-op. A rejected
  send reaches the lifecycle caller's error notice. The ordinary Activities list sends its own
  undoable archive intent. The changed revision refreshes its archive query.

### Company setting writes

[`useSettingsViewModel.updateSetting`](../apps/frontend/src/components/settings/useSettingsViewModel.ts)
passes a patch to `updateCompany` for the active company. The
[Company name field](../apps/frontend/src/components/settings/SettingsCompanySections.tsx)
uses this path for Editors and higher; Viewers see read-only text. Name validation and
normalisation match company setup, and a failed request preserves the draft. The store stops read-only writes and
rejects invalid working days. `buildSettingsUpdate` limits the patch and omits no-op intents.
[`SettingsIntentService.update`](../apps/backend/app/services/planning/handlers/settings_intent_service.ts)
owns the handler in the [shared write trace](#planning-reads-and-writes). It checks the extra
permission for Overview access and refuses changing established calendar fields. A successful
change reconciles the projected receipt as described above.

### Operator actions

[Install one agency](installation/US-INS-01-install-one-agency.md) covers installation and browser
setup. [Monitor service and backup health](installation/US-INS-02-monitor-service-and-backups.md)
traces the public probes and separate backup checks. [Import a company export](data/US-DAT-02-import-json.md)
covers moving planning into the fresh beta company. These additional operator actions have runbooks.

| Action                                           | Guide and implementation                                                                                                                                                                                                                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create, list, verify and prune a backup          | [Scheduled and manual bundles](../docs-src/self-hosting/backups-and-restore.md#scheduled-and-manual-bundles). CapacityLens registers SQLite Backup's `db:backup` command in [`adonisrc.ts`](../apps/backend/adonisrc.ts#L28).                                                               |
| Stage, verify and adopt a restore                | [Restore a bundle](../docs-src/self-hosting/backups-and-restore.md#restore-a-bundle). Stage into a new path, validate it and preserve the original database during recovery.                                                                                                                |
| Recover a sole Owner's access                    | [Recover a sole Owner's local password](../docs-src/self-hosting/backups-and-restore.md#recover-a-sole-owners-local-password) and [`OwnerRecoveryService`](../apps/backend/app/services/operator/owner_recovery_service.ts). Stop the service and deliver the audited reset link privately. |
| Resolve a blocked first-company setup            | [The native install guide](../docs-src/self-hosting/install-without-docker.md) and [`company:initialize`](../apps/backend/commands/company_initialize.ts). This is an operator recovery path.                                                                                               |
| Approve an existing account                      | [Sign-in and access](../docs-src/sign-in/index.md) and [Account Admission configuration](../apps/backend/config/admission.ts). `admission:approve` records the approval; the domain restriction still applies.                                                                              |
| Replace a disposable non-production installation | [Replace an installation](../docs-src/self-hosting/backups-and-restore.md#replace-an-installation) and [`app:reset`](../apps/backend/commands/app_reset.ts). The command requires an unused destination and explicit disposable confirmation.                                               |
| Choose the tagged Compose installation path      | [Install with Docker](../docs-src/self-hosting/install-with-docker.md). Use the guide for the chosen release. The first company still starts from the browser setup journey.                                                                                                                |
