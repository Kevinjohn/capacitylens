# Decision gaps and retained capabilities

This records differences found while reconciling the catalogue with current source and
[decisions.md](../decisions.md). It does not change the agreed decisions or authorise product
changes. Source inspection establishes the controls that exist; it is not runtime verification
of every implementation guarantee.

## Differences requiring reconciliation

| Gap                                                 | Agreed target or documented expectation                                                                                  | Current behaviour and evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planning read refusal copy                          | A read failure identifies the operation and lets the person decide how to recover.                                       | [`readPlanningProblem`](../../apps/frontend/src/data/planning/planningNotices.ts#L30) selects the write-refusal notice for a 403 from a read, when the error does not drop planning scope. See [Read the planning error](navigation/US-NAV-04-persist-error-banner.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Diagnostics error body                              | [API errors](../decisions.md#accounts-admission-and-security) use `{ errors: [{ code, message }] }`.                     | [Diagnostics' 503](../../apps/backend/app/exceptions/diagnostics_unavailable_exception.ts#L9) sends a flat server report the diagnostics screen can display. The guide and [story](settings/US-SET-16-diagnostics.md) document this observed exception. The standing contract still needs reconciliation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Edit an allowed field on a private row              | [Private names](../decisions.md#data-and-company-separation) stay protected while another permitted field can be edited. | The [projection](../../packages/shared/src/domain/privateNames.ts#L65) adds quotes to a private code name. [Client Save](../../apps/frontend/src/components/clients/ClientForm.tsx#L95) and [Project Save](../../apps/frontend/src/components/projects/ProjectForm.tsx#L170) validate the disabled projected Name with the 100-character name limit. A valid 99- or 100-character code name can block the form before the server receives the edit.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Palette resource jump and collapsed fallback groups | Selecting a resource in the palette should reveal its row in Schedule.                                                   | The [row jump](../../apps/frontend/src/store/slices/schedulerSlice.ts#L125) opens a discipline or the literal fallback `none`. [Schedule grouping](../../apps/frontend/src/components/scheduler/schedulerModel.ts#L130) uses other fallback group IDs. When such a group is collapsed, the row can remain absent from the [scroll targets](../../apps/frontend/src/components/scheduler/SchedulerGridRows.tsx).                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Placeholder assignment copy                         | The form should describe the actual project choices.                                                                     | [Allocation target fields](../../apps/frontend/src/components/scheduler/AllocationTargetFields.tsx) can show **Placeholder — locked to its bound project** for an unbound placeholder. Without a bound project, the [project options](../../apps/frontend/src/components/scheduler/allocationDialogSelection.ts) follow the ordinary choice rules.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Product orientation dismissal                       | [Product orientation](../decisions.md#product) specifies a versioned device preference scoped to the person and company. | The [hook](../../apps/frontend/src/components/useProductOrientation.ts#L36) writes that local preference and also sends a dismissal to the server for the signed-in person and company outside View as member; the server stores an unversioned dismissal in [GettingStartedService](../../apps/backend/app/services/getting_started_service.ts#L63). It affects only that person, not other company members. The current browser stays hidden if the write fails while other browsers may still show guidance. The saved server dismissal also hides guidance, so a copy version bump does not resurface guidance in an already-dismissed company. View-as does not write to the server, but an existing server dismissal is still read and can hide guidance there. Only the local key is available in no-company scope. See [the story](navigation/US-NAV-12-product-orientation.md). |

### Further behaviour to reconcile

- **Restore usually has no opening timestamp.** The [planning decision](../decisions.md#data-and-company-separation)
  describes per-row checks on lifecycle changes. [Archive recovery rows](../../packages/shared/src/domain/lifecycle/archiveRecovery.ts)
  have no `updatedAt`. [The browser](../../apps/frontend/src/hooks/useLifecycleOperations.ts#L59)
  reads the timestamp from the active slice, where directly archived rows are normally absent.
  [The writer](../../apps/backend/app/services/planning/planning_writer_service.ts#L79) checks a supplied
  timestamp and still requires the row to be archived on Restore. Decide whether the archive read
  must carry a version for the operator's original selection.

- **An admission search can return more than 25 requests at once.** The
  [management list decision](../decisions.md#product) sets 25 rows per page.
  [The admission search service](../../apps/backend/app/services/admission/admission_decision_service.ts)
  keeps every email match from each complete package page until it has at least 25 matches or the
  queue ends, so a response can contain up to 49 matches. The unfiltered queue reads one package
  page at a time. Decide how to keep the 25-row limit while preserving the remaining matches.
- **The empty admission card hides search.** The [management list decision](../decisions.md#product)
  says server-paged queues always show search. [Waiting for approval](../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx)
  leaves the card visible when all queues are empty and hides its search. Clarify whether the
  always-visible rule applies to this empty card.
- **Archive recovery reads are filtered and paged in the browser.** The
  [management list decision](../decisions.md#product) requires server search and pagination for
  lists outside the planning slice. [The archive recovery query](../../apps/frontend/src/hooks/useArchiveRecovery.ts)
  reads all recoverable identities through a separate endpoint, and
  [the archive section](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)
  searches and pages that result locally. Clarify whether the separate transactional archive
  projection qualifies for the planning-list exception.
- **Overview does not paginate or search people.** The
  [capacity table](../../apps/frontend/src/components/capacity-overview/CapacityOverviewTableGrid.tsx)
  renders all rows in each expanded group. Existing horizon and availability controls do not
  provide row search or pagination. Clarify whether the
  [management list decision](../decisions.md#product) also applies to the capacity comparison
  table. See [Review capacity](capacity-overview/US-CAP-01-review-four-week-capacity.md).

- **Some allocation errors have no matching focus target.** The field-error convention associates
  an inline failure with its control. The
  [allocation preflight](../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L154)
  can report `startDate`, while the date controls use `dates` as their error key. The
  [focus hook](../../apps/frontend/src/hooks/useFieldError.ts#L34) does not fall back to the
  alert for an unmatched non-null key. The alert is displayed, but the date control is not
  marked or focused for that refusal. A resource failure can also lack a rendered picker when
  the create form uses a fixed resource. Reconcile these mappings with the field-focus contract.

- **Removing a working day can remove its ordinary allocation load from capacity figures.**
  [Scheduling invariants](../decisions.md#scheduling-invariants) say narrowing a working pattern
  leaves existing allocations in place so the resulting over-capacity remains visible. The
  [availability rule](../../packages/shared/src/lib/capacity/availability.ts#L135) sets availability
  to zero on a removed weekday, and the
  [load rule](../../packages/shared/src/lib/capacity/primitives.ts#L75) excludes ordinary allocation
  load on that day too. The booking stays stored and visible, but a removed working day alone
  does not create an over-capacity marker. Reduced hours on a retained working day can still do so.
  Reconcile that distinction with the standing rule.

- **Planning conflicts can disappear.** The [planning cache](../../apps/frontend/src/data/planning/planningCache.ts#L522)
  records a 409 refusal and starts a fresh read. The [notice rules](../../apps/frontend/src/data/planning/planningNotices.ts#L4)
  suppress a separate toast for 409. Successful reconciliation can therefore clear a known
  refusal without leaving visible feedback. [Browser data](../decisions.md#browser-data) calls
  for visible failures. See [Read the planning error](navigation/US-NAV-04-persist-error-banner.md).
- **A scope change can focus orientation again.** A change to another eligible scope without a saved
  dismissal can remount [the guidance](../../apps/frontend/src/components/AppShell.tsx#L189) and focus
  its [heading](../../apps/frontend/src/components/ProductOrientation.tsx#L17). See
  [Understand the product at entry](navigation/US-NAV-12-product-orientation.md).
- **Import help understates what is replaced.** The
  [in-app text](../../packages/i18n/messages/en.json#L163) says the import keeps setup settings.
  The [import transaction](../../apps/backend/app/services/company_import_service.ts#L242) replaces
  the supported settings, including company name, week start and time zone. It keeps the
  destination company ID, sign-ins and memberships. See [Import JSON](data/US-DAT-02-import-json.md).
- **Clearing an allocation Note keeps the previous value.** The
  [form submit](../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L96) omits an empty
  Note and the [update builder](../../apps/frontend/src/data/planning/planningIntents.ts#L104)
  skips omitted properties. Replacing the text works. Decide whether clearing this optional
  field should remove the note. See [Edit an allocation](allocation/US-ALL-02-edit.md).

### Boundaries to settle if behaviour changes

- **Membership recovery.** The
  [company entry screen](../../apps/frontend/src/components/company/CompanyAccessRecovery.tsx#L29)
  can tell a suspended member to ask for an invite. They need **Restore membership** instead.
- **View as member stop reason.** The [browser](../../apps/frontend/src/auth/masqueradeModel.ts)
  can send a reason for the retained company-transition path. The
  [controller](../../apps/backend/app/controllers/masquerade_controller.ts#L86) passes only the
  checked context to the package stop call. Decide if the product needs a separate audit reason.
- **Planning deletion retention.** [The current writer](../../apps/backend/app/services/planning/planning_writer_service.ts#L125)
  deletes bookings, time off, company closures, phases and disciplines in the transaction.
  [#2928](https://github.com/Kevinjohn/capacitylens/issues/2928) proposes retaining those rows
  with Lucid Soft Delete. Retention and cleanup remain open. No new recovery action is available.
  [Example-data eligibility](../../apps/backend/app/services/example_company.ts#L246) counts all
  bookings still present, together with archived resources, clients and projects. The built-in
  Internal client is exempt.

- Settings keeps time zone and week start fixed after setup. A full beta import replaces those
  supported settings as part of the [import transaction](../../apps/backend/app/services/company_import_service.ts).
  The import story identifies this separate operation. The import request rejects unknown outer
  fields and the [document parser](../../apps/backend/app/services/export/company_export.ts) selects supported
  nested keys. Company name is editable through the ordinary settings path, as recorded below.
- Resource forms can assign or replace a discipline. The blank placeholder is the unset starting
  state and the existing picker has no ordinary clear action. See
  [Choose a discipline](resources/US-RES-08-discipline-grouping.md).
- The individual anonymisation control is in archived resources. The
  [authorised API](../../apps/backend/start/routes/anonymise.ts) can also reach an active resource.
  See [Anonymise a resource](resources/US-RES-16-anonymise-resource.md).
- The palette lists active Internal projects that the planning filter can select. The destination
  visibility rule remains in [decisions.md](../decisions.md#data-and-company-separation).
  See [Use the command palette](navigation/US-NAV-08-command-palette.md).
- The [palette resource jump](../../apps/frontend/src/store/slices/schedulerSlice.ts#L110) can
  also miss a collapsed fallback band when the resource has a stored discipline and the
  company has turned disciplines off. The [rendered band](../../apps/frontend/src/components/scheduler/schedulerModel.ts#L130)
  need not use that discipline ID.
- Switching the draw mode alone does not invalidate the
  [current lane gesture](../../apps/frontend/src/components/scheduler/useResourceLaneInteraction.ts#L112).
  [The form open handler](../../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L130)
  reads the mode at release. Decide whether a mode change should cancel a gesture already in
  progress. See [Switch draw mode](toolbar/US-TBR-05-draw-mode.md).

## Resolved catalogue gaps

- **Opening timestamp on allocation edits.** [Save](../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L175)
  passes the opening timestamp when available. [updateAllocation](../../apps/frontend/src/store/planningActions.ts#L372)
  uses it or the existing row timestamp. The [planning sender](../../apps/frontend/src/store/slices/planningSessionSlice.ts#L150)
  forwards it to the cache. An earlier queued write can advance the timestamp for a later edit
  to the same row. See [Edit an allocation](allocation/US-ALL-02-edit.md).

- **Sidebar shortcut with an open dialog — resolved.** The
  [shortcut guard](../../apps/frontend/src/lib/shortcutFilters.ts#L18) recognises
  dialog and alert-dialog roles unless marked `aria-modal="false"` or `data-closed`.
  The earlier gap that required `aria-modal="true"` is superseded by this implementation.

- **Password-context wording — clarified.** The
  [account decision](../decisions.md#accounts-admission-and-security) now specifies a local part
  of at least four characters, matching the
  [pinned package policy](https://github.com/Kevinjohn/oss-adonisjs-account-kit/blob/v0.17.6/src/password_screening.ts#L43-L75)
  and the password stories. Product behaviour is unchanged.

- **Company rename — fixed by [#2675](https://github.com/Kevinjohn/capacitylens/pull/2675).**
  Editors and higher can rename the company in Settings; Viewers see read-only text. The
  [Company details story](settings/US-SET-01-calendar-settings.md) follows the implemented
  validation and save path. Schedule Undo does not cover company settings. Time zone and week start remain fixed for ordinary settings
  edits; the full-import operation above is separate. This closes the deferred control in
  [#2461](https://github.com/Kevinjohn/capacitylens/issues/2461).

- **Replacement invitation fragment while signed in — resolved.** The
  [signed-in invitation gate](../../apps/frontend/src/auth/SignedInInvitationGate.tsx#L49) and the
  signed-out [invitation route](../../apps/frontend/src/router.tsx#L151) share
  [`useInvitationLink`](../../apps/frontend/src/auth/useInvitationLink.ts#L36). Browser startup,
  the pending or failed session gate and both mounted screens take the current fragment.
  A hash change remounts the active view. When an invitation view unmounts after navigation away,
  its cleanup clears the retained proof.
  The sign-out action reopens the latest invitation after reload, and a session that ends elsewhere
  can hand the retained link to the signed-out screen in the same page. See
  [Check my invitation link](team/US-TEAM-04-accept-invitation.md).

## Deliberately retained features

These are availability records, not automatically defects or commitments to bring a feature back.
The matrix keeps every historical story discoverable by status.

| Capability                                          | Availability | Evidence and treatment                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Project phases and assigning an activity to a phase | Hidden       | The current [project form](../../apps/frontend/src/components/projects/ProjectForm.tsx) has no phase-management entry; the [activity form](../../apps/frontend/src/components/activities/ActivityForm.tsx) preserves phase attribution but renders no phase picker. Keep the existing project and activity stories. The decision permits phase references; it does not promise a current phase editor. |

## Planned availability

- [Install one agency instance](installation/US-INS-01-install-one-agency.md) uses
  [SQLite](../../apps/backend/config/database.ts). The [database decision](../decisions.md#data-and-company-separation)
  records PostgreSQL 16 as an optional future target requiring explicit approval. It has no
  installation option in this release.

## Source capabilities without an ordinary UI

- **Admission reversal:** the [approval panel](../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx)
  offers Approve and Decline for the applicable states, with no revocation control. Stories
  describe those rendered actions. **Members** offers **Approve access** for a member whose approval is
  not granted. See [Approve or decline company admission](settings/US-SET-19-company-admission.md) for the approval path. There is no withdrawal action. The [command registration](../../apps/backend/adonisrc.ts) also excludes
  `admission:revoke`. [Cancelling a waiting setup approval](installation/US-INS-24-recover-bootstrap.md)
  cannot withdraw an existing account decision.

## Coverage omissions addressed

- [Member search](team/US-TEAM-17-browse-members.md) and [invitation search](team/US-TEAM-18-browse-invitations.md)
  cover the two server-paged lists separately from the actions on each row.
- [Live planning updates](data/US-DAT-11-sync-planning.md) and [consecutive saves](scheduler/US-SCH-21-sequence-and-confirm-schedule-changes.md)
  distinguish a teammate's new revision from the current browser's pending edits.
- [Verified Linux archives](installation/US-INS-25-verify-linux-release.md), [Compose installation](installation/US-INS-26-compose-installation.md)
  and [handover](installation/US-INS-27-verify-and-hand-over.md) cover the release and operational checks around first setup.

- [Trace a request](installation/US-INS-21-trace-request.md) and
  [review request limits](installation/US-INS-22-api-budgets.md) cover response headers,
  service logs and retries separately from health checks. The
  [packaged environment example](../../packaging/release/capacitylens.env.example#L18) describes
  a budget per browser. The [limiter](../../apps/backend/start/limiter.ts) counts signed-in
  users and signed-out client addresses. Follow the [configuration guide](../docs/self-hosting/configuration.md#network-and-logging).
- [Rollback](installation/US-INS-23-roll-back-release.md) covers the choice between reusing
  an unchanged database and staging a pre-upgrade bundle with the earlier build.

- [Fresh beta planning migration](installation/US-INS-03-restore-beta-planning.md) covers the source Owner’s
  full export, a fresh destination, import and restoring the team’s access. The [operator reference](REFERENCE.md#operator-actions)
  indexes installation, release upgrades, monitoring, backup creation, restoration, pruning, account
  recovery and disposable reset by outcome.
- [Review admission requests](team/US-TEAM-16-review-admission-requests.md) covers queue browsing separately from its decision action.
  [Team coverage](COVERAGE.md#team) distinguishes resending and revoking invitations and changing
  a member’s role, suspension and restoration. Admission approval and session revocation have their
  own entries.
- Active browsing has separate entries for [activities](activities/US-ACT-06-browse-activities.md),
  [clients](clients/US-CLI-07-browse-clients.md), [projects](projects/US-PRJ-07-browse-projects.md) and
  [disciplines](disciplines/US-DIS-05-browse-disciplines.md).
  The existing archive stories now describe the shared ready-only archive query and inline failures
  for every writer role. [Review company closures](time-off/US-TOF-10-review-company-closures.md)
  covers the forward-looking closure list separately from personal time off.
- [Reduced motion](navigation/US-NAV-23-respect-reduced-motion.md) follows the system preference.
  [Deleting the rest of a booking series](allocation/US-ALL-12-delete-future-occurrences.md) covers
  the distinct batch deletion and undo outcome.

## Evidence limits

- The review covers user-facing capabilities and the agreed product rules relevant to their
  availability, roles and fields. It is not a fresh audit of every security or transaction invariant.
- Source and existing tests are evidence for the catalogue. A test link points to that evidence.
  Documentation validation checks links, identifiers, diagrams and agreement between the index
  and matrix.
- Operator installation remains a separate context. The catalogue does not expand product scope
  to include hosting controls in the application.
