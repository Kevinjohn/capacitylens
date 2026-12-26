# Account boundary architecture

> Status: Account Kit, Account Admission and Access Control. CapacityLens uses password sign-in.

## Outcome

Account Kit owns accounts, password credentials, sessions, email verification, password recovery
and invitations. Account Admission owns the evidence and evaluation for domain, invitation and
approval requirements. Access Control owns scoped membership operations and provides Bouncer
abilities for the permission keys CapacityLens declares in `packages/shared/src/domain/access.ts`.
CapacityLens owns companies, role definitions, member-to-resource links, scheduling and the
screens that present these outcomes.

The host configures the account and admission packages in `apps/backend/config/account_kit.ts`
and `apps/backend/config/admission.ts`. The `PackageCallbacksProvider` registers the Account Kit
adapter and the integration callbacks. CapacityLens controllers and services call the packages'
public interfaces.

Both sides share one process, one SQLite file and one migration ledger. There is no separate
account service or database.

## What CapacityLens decides

- **Invitation permission.** An active, admitted Owner or Admin may invite, list and manage
  invitations. The role is re-read inside the Kit's insert transaction, so a demotion committed
  while an invitation waits for the write lock refuses the send. Invitations never carry Owner.
- **Acceptance.** Within the Kit's acceptance transaction, Account Admission records evidence,
  Access Control creates the membership for a company-scoped invitation, and CapacityLens writes
  the audit and advances the planning revision. An unscoped invitation creates no membership.
  Company setup separately grants Owner to the eligible first identity.
- **Admission decisions.** CapacityLens supplies the live actor and target permission rules.
  Account Admission evaluates those rules with the actor's admission. The **Waiting for approval**
  panel offers **Approve** and **Decline**, and the server decision endpoint accepts only those two:
  Suspend is the one way to cut off a member (#2744).
  Admission needs approval, plus an allowed email domain if `CAPACITYLENS_ALLOWED_EMAIL_DOMAINS` is
  set. `withInvitationEvidence(..., { approve: true })` records the inviter's approval on
  acceptance, and the callbacks provider uses it only while Access Control's `manageInvitation`
  still lets the inviter send that invitation; an operator invitation, or one from an inviter since
  demoted, suspended or no longer admitted, leaves the account waiting. Invitation evidence is optional, so the package's `admission:grant-invitation` command
  is disabled; the operator approves a waiting account with `admission:approve`.
- **Join.** An Owner or Admin's approval grants the membership with the assignable role in recorded
  invitation evidence, or Viewer, and audits it against the approver. A grant that fails after the
  approval commits is made on the person's next session read while the installation has one company.
  With more than one, nothing is granted, because the approval does not record its company, and the
  join step is refused. With one company, a person still without a
  membership after an operator approval can join with the same role after
  verifying the address and meeting the configured admission requirements. A suspended member needs a manager to restore their membership.
- **Credential changes.** `onCredentialsChangedTransaction` records the change against every company
  the identity belongs to.

## Package policies and host configuration

Account Kit applies its password policy, token lifetimes, throttling, credential and session rules,
and calls the configured delivery adapter. CapacityLens configures seven-day invitations,
fourteen-day session idle expiry, and SMTP delivery. Credential changes end every session.
Invitations, email verification and password reset links use that SMTP delivery when configured.
Password-change, reset-completion and account-deletion notices carry no bearer. Without a configured
`CAPACITYLENS_MAIL_HOST`, email verification and password resets are refused with
`E_MAIL_UNAVAILABLE`, while creating or resending an invitation captures the single-use acceptance
link once in memory and returns it to the issuing Owner or Admin to share privately. Production
links require an HTTPS public origin.

Account Admission evaluates approval and any allowed-domain restriction. Accepting an Owner or
Admin's invitation records invitation evidence and that inviter's approval in one transaction.
CapacityLens configures those requirements and supplies the rules for who can make decisions.

## First identity

The operator command `node ace.js admission:bootstrap <email>` prints a
one-time link for an unscoped invitation. Account Admission stores approval waiting for that
invitation in the same transaction as issuance. Acceptance attaches that approval to the new
identity, and any configured domain restriction still applies. The invitation's default Owner role
is evidence only and grants nothing. The eligible first identity becomes Owner when they create
the company.

## Member-to-resource links

The `account_member_resources` control table links one member to one scheduled person, shown in the
member directory. It has no foreign keys into scheduling data; a suspended member keeps their link.
Ordinary product writes keep resource kind immutable; the database cleanup trigger also removes a
link if a stored person resource changes to another kind. The scheduling graph uses database
triggers to reject cross-company references; control links are instead validated transactionally.
Imports preserve valid links and check their references in the import transaction. Archived and
anonymised resources and their links remain stored.

## Known accepted limits

- There is no administrative password reset for another member. An Owner or Admin can sign a
  member they manage out everywhere.
- Identities are never merged by email.
