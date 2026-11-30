# Decision gaps and retained capabilities

This records differences found while reconciling the catalogue with current source and
[DECISIONS.md](../DECISIONS.md). It does not change the agreed decisions or authorise product
changes. Source inspection establishes the controls that exist; it is not runtime verification
of every implementation guarantee.

## Differences requiring reconciliation

| Gap                                                 | Agreed target or documented expectation                                                                                  | Current behaviour and evidence                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening timestamp on allocation edits               | [Planning writes](../DECISIONS.md#data-and-company-separation) carry the row's opening `updatedAt` on edit-form saves.   | [Allocation Save](../apps/frontend/src/components/scheduler/allocationSubmit.ts#L162) checks the opening planning scope and company revision in the browser. The [store write](../apps/frontend/src/store/slices/allocationSlice.ts#L138) omits `expectedUpdatedAt`. The [server compares the row token](../apps/backend/app/services/planning/entity_write_service.ts#L143) when supplied. See [Edit an allocation](allocation/US-ALL-02-edit.md). |
| Initial company directory failure                   | [Data errors](../DECISIONS.md#browser-data) stay visible and retryable.                                                  | A failed initial directory read other than the handled ambiguity case can leave the [company directory](../apps/frontend/src/auth/useCompanySummaries.ts#L118) incomplete. The [entry view](../apps/frontend/src/components/company/CompanyAccessRecovery.tsx#L10) displays **Loading** without an error or retry control. See [Wait for the requested page](navigation/US-NAV-03-loading-gate.md).                                                 |
| Planning read refusal copy                          | A read failure identifies the operation and lets the person decide how to recover.                                       | [`readPlanningProblem`](../apps/frontend/src/data/planning/planningNotices.ts#L29) selects the write-refusal notice for a 403 from a read, when the error does not drop planning scope. See [Read the planning error](navigation/US-NAV-04-persist-error-banner.md).                                                                                                                                                                                |
| Diagnostics error body                              | [API errors](../DECISIONS.md#accounts-admission-and-security) use `{ errors: [{ code, message }] }`.                     | [Diagnostics' 503](../apps/backend/app/exceptions/diagnostics_unavailable_exception.ts#L9) sends a flat server report the diagnostics screen can display. The guide and [story](settings/US-SET-16-diagnostics.md) document this observed exception. The standing contract still needs reconciliation.                                                                                                                                              |
| Edit an allowed field on a private row              | [Private names](../DECISIONS.md#data-and-company-separation) stay protected while another permitted field can be edited. | The [projection](../packages/shared/src/domain/privateNames.ts#L65) adds quotes to a private code name. [Client Save](../apps/frontend/src/components/clients/ClientForm.tsx#L95) and [Project Save](../apps/frontend/src/components/projects/ProjectForm.tsx#L170) validate the disabled projected Name with the 100-character name limit. A valid 99- or 100-character code name can block the form before the server receives the edit.          |
| Sidebar shortcut while a dialog is open             | The [sidebar shortcut](../DECISIONS.md#product) yields while any dialog is open.                                         | The [shortcut guard](../apps/frontend/src/lib/shortcutFilters.ts#L18) queries open elements marked `aria-modal="true"`. Some [alert dialogs](../apps/frontend/src/components/ui/alert-dialog.tsx#L53) and the [palette dialog](../apps/frontend/src/components/CommandPalette.tsx) can lack that marker, leaving the shortcut available outside their text-entry controls.                                                                          |
| Palette resource jump and collapsed fallback groups | Selecting a resource in the palette should reveal its row in Schedule.                                                   | The [row jump](../apps/frontend/src/store/slices/schedulerSlice.ts#L125) opens a discipline or the literal fallback `none`. [Schedule grouping](../apps/frontend/src/components/scheduler/schedulerModel.ts#L130) uses other fallback group IDs. When such a group is collapsed, the row can remain absent from the [scroll targets](../apps/frontend/src/components/scheduler/useSchedulerGridVirtualization.ts#L81).                              |
| Dismiss after a refused deletion                    | A user who receives a deletion refusal can recover from the open confirmation.                                           | A failed time-off, closure or discipline deletion leaves the [confirmation](../apps/frontend/src/components/common/ConfirmRemoveDialog.tsx#L31) open with a notice. The [confirm dialog](../apps/frontend/src/components/common/dialogs.tsx#L202) keeps its confirmed state, so dismissal stays blocked.                                                                                                                                            |
| Placeholder assignment copy                         | The form should describe the actual project choices.                                                                     | [Allocation target fields](../apps/frontend/src/components/scheduler/AllocationTargetFields.tsx) can show **Placeholder — locked to its bound project** for an unbound placeholder. Without a bound project, the [project options](../apps/frontend/src/components/scheduler/allocationDialogSelection.ts) follow the ordinary choice rules.                                                                                                        |

### Password-context screening qualification

[The account decision](../DECISIONS.md#accounts-admission-and-security) says new passwords reject
the account's email address or local part. The configured
[Account Kit password rules](../apps/backend/config/account_kit.ts) enable this check, but the
[pinned 0.12.0 implementation](https://github.com/Kevinjohn/oss-adonisjs-account-kit/blob/v0.12.0/src/password_screening.ts#L31)
only matches context terms of at least four Unicode characters after normalisation. A shorter
local part alone therefore does not cause a context refusal. The password stories and account
guide describe this threshold. Confirm whether the decision's shorthand intends this package
minimum; requiring shorter matches would need a separate package-policy change.

### Further behaviour to reconcile

- **Planning conflicts can disappear.** The [planning cache](../apps/frontend/src/data/planning/planningCache.ts#L546)
  records a 409 refusal and starts a fresh read. The [notice rules](../apps/frontend/src/data/planning/planningNotices.ts#L4)
  suppress a separate toast for 409. Successful reconciliation can therefore clear a known
  refusal without leaving visible feedback. [Browser data](../DECISIONS.md#browser-data) calls
  for visible failures. See [Read the planning error](navigation/US-NAV-04-persist-error-banner.md).
- **A scope change can focus orientation again.** [Product orientation](../DECISIONS.md#product)
  allows initial and requested focus and says background changes do not repeatedly steal focus. A
  change to another eligible scope without a saved dismissal can remount [the guidance](../apps/frontend/src/components/AppShell.tsx#L181)
  and trigger its [heading focus](../apps/frontend/src/components/ProductOrientation.tsx#L17).
  See [Understand the product at entry](navigation/US-NAV-12-product-orientation.md).
- **Import help understates what is replaced.** The
  [in-app text](../apps/frontend/messages/en.json#L153) says the import keeps setup settings.
  The [import transaction](../apps/backend/app/services/company_import_service.ts#L250) replaces
  the supported settings, including company name, week start and time zone. It keeps the
  destination company ID, sign-ins and memberships. See [Import JSON](data/US-DAT-02-import-json.md).
- **Clearing an allocation Note keeps the previous value.** The
  [form submit](../apps/frontend/src/components/scheduler/allocationSubmit.ts#L95) omits an empty
  Note and the [update builder](../apps/frontend/src/data/planning/planningIntents.ts#L96)
  skips omitted properties. Replacing the text works. Decide whether clearing this optional
  field should remove the note. See [Edit an allocation](allocation/US-ALL-02-edit.md).

### Boundaries to settle if behaviour changes

- **Reset and membership recovery.** The
  [reset form](../apps/frontend/src/auth/ResetPassword.tsx#L121) keeps invalid or expired links on
  the form with an inline error. Its sign-in link is only shown after success or an unknown
  result. The [company entry screen](../apps/frontend/src/components/company/CompanyAccessRecovery.tsx#L20)
  can tell a suspended member to ask for an invite. They need **Restore membership** instead.
- **View as member stop reason.** The [browser](../apps/frontend/src/auth/masqueradeModel.ts#L263)
  can send a reason for the retained company-transition path. The
  [controller](../apps/backend/app/controllers/masquerade_controller.ts#L75) passes only the
  checked context to the package stop call. Decide if the product needs a separate audit reason.
- **Example-data eligibility.** The [eligibility read](../apps/backend/app/services/example_data_service.ts#L53)
  includes archived rows but still uses the Allocation model's
  [default deletion scope](../apps/backend/app/models/allocation.ts#L11). A retained deleted
  allocation is excluded from the check. The UI copy and story must distinguish this from
  the archived rows that block seeding. Decide if retained deletions should also block it.

- Settings keeps time zone and week start fixed after setup. A full beta import replaces those
  supported settings as part of the [import transaction](../apps/backend/app/services/company_import_service.ts).
  The import story identifies this separate operation. The import request rejects unknown outer
  fields and the [document parser](../packages/shared/src/data/companyExport.ts) selects supported
  nested keys. Company name is editable through the ordinary settings path, as recorded below.
- Resource forms can assign or replace a discipline. The blank placeholder is the unset starting
  state and the existing picker has no ordinary clear action. See
  [Choose a discipline](resources/US-RES-08-discipline-grouping.md).
- The individual anonymisation control is in archived resources. The
  [authorised API](../apps/backend/start/routes/anonymise.ts) can also reach an active resource.
  See [Anonymise a resource](resources/US-RES-16-anonymise-resource.md).
- The palette lists active Internal projects that the planning filter can select. The destination
  visibility rule remains in [DECISIONS.md](../DECISIONS.md#data-and-company-separation).
  See [Use the command palette](navigation/US-NAV-08-command-palette.md).
- The [palette resource jump](../apps/frontend/src/store/slices/schedulerSlice.ts#L125) can
  also miss a collapsed fallback band when the resource has a stored discipline and the
  company has turned disciplines off. The [rendered band](../apps/frontend/src/components/scheduler/schedulerModel.ts#L130)
  need not use that discipline ID.
- Switching the draw mode alone does not invalidate the
  [current lane gesture](../apps/frontend/src/components/scheduler/useResourceLaneInteraction.ts#L108).
  [The form open handler](../apps/frontend/src/components/scheduler/SchedulerGrid.tsx#L128)
  reads the mode at release. Decide whether a mode change should cancel a gesture already in
  progress. See [Switch draw mode](toolbar/US-TBR-05-draw-mode.md).

## Resolved catalogue gaps

- **Company rename — fixed by [#2675](https://github.com/Kevinjohn/capacitylens/pull/2675).**
  Editors and higher can rename the company in Settings; Viewers see read-only text. The
  [Company details story](settings/US-SET-01-calendar-settings.md) follows the implemented
  validation, save and Undo path. Time zone and week start remain fixed for ordinary settings
  edits; the full-import operation above is separate. This closes the deferred control in
  [#2461](https://github.com/Kevinjohn/capacitylens/issues/2461).

## Deliberately retained features

These are availability records, not automatically defects or commitments to bring a feature back.
The matrix keeps every historical story discoverable by status.

| Capability                                          | Availability | Evidence and treatment                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Project phases and assigning an activity to a phase | Hidden       | The current [project form](../apps/frontend/src/components/projects/ProjectForm.tsx) has no phase-management entry; the [activity form](../apps/frontend/src/components/activities/ActivityForm.tsx) preserves phase attribution but renders no phase picker. Keep the existing project and activity stories. The decision permits phase references; it does not promise a current phase editor. |

## Source capabilities without an ordinary UI

- **Member sign-in tracking:** the server route and mutation support recording sign-ins, but
  [MembersSection](../apps/frontend/src/components/team/MembersSection.tsx) renders neither its
  toggle nor its column; the [existing visibility test](../apps/frontend/src/components/team/MembersSection.lifecycle.test.tsx#L313)
  explicitly expects them to be hidden. The retained team story is Hidden, not a claim of a
  current menu action.
- **Open self-service sign-up:** [auth routes](../apps/backend/start/routes/auth.ts#L15) expose
  password sign-up under the configured admission rules, but the current
  [sign-in screen](../apps/frontend/src/auth/SignInScreen.tsx) has no sign-up form or link.
  The available account-creation journey is the emailed invitation. The server still enforces the agreed sign-up rules.
- **Admission reversal:** the [approval panel](../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx)
  offers Approve and Decline for the applicable states, with no revocation control. Stories
  describe those rendered actions rather than inventing a button from the admission record’s revoked state.

## Coverage omissions addressed

The **New** labels in [COVERAGE.md](COVERAGE.md) mark entries added in the catalogue's baseline
expansion or documented subsequently. This refresh preserves all existing story paths and
identifiers and adds [Sign out a member everywhere](team/US-TEAM-12-sign-out-member-sessions.md)
as a separate outcome from changing membership access. The
[operator reference](REFERENCE.md#operator-actions) maps backup, staged restore and recovery to
their runbooks.

## Evidence limits

- The review covers user-facing capabilities and the agreed product rules relevant to their
  availability, roles and fields. It is not a fresh audit of every security or transaction invariant.
- Source and existing tests are evidence for the catalogue. A test link points to that evidence.
  Documentation validation checks links, identifiers, diagrams and agreement between the index
  and matrix.
- Operator installation remains a separate context. The catalogue does not expand product scope
  to include hosting controls in the application.
