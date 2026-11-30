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
  panel offers **Approve** and **Decline**. The server decision endpoint also accepts revocation.
  Admission needs both invitation evidence and approval, plus an allowed email domain if
  `CAPACITYLENS_ALLOWED_EMAIL_DOMAINS` is set.
- **Grant and join.** An operator can record invitation evidence for a verified existing account
  with `admission:grant-invitation`. After satisfying all admission requirements, a person without a
  membership can join the existing company with an assignable evidence role or Viewer. An
  existing suspended membership must be restored through member management.
- **Credential changes.** `onCredentialsChangedTransaction` records the change against every company
  the identity belongs to.

## What the Kit decides

Password policy bounds, link lifetimes (invitations last seven days), throttling, session idle
expiry (fourteen days), ending every session on a credential change, and mail delivery. Every
emailed flow needs `CAPACITYLENS_MAIL_HOST`; without it, sending an invitation refuses with
`E_MAIL_UNAVAILABLE`. Production action links require an HTTPS public origin.

## First identity

The operator command `node ace.js admission:bootstrap <email> --role=viewer` prints a
one-time link. The bootstrap role grants nothing on its own; the person who accepts the link creates
the company and becomes its Owner.

## Member-to-resource links

The `account_member_resources` control table links one member to one scheduled person, shown in the
member directory. It has no foreign keys into scheduling data; a suspended member keeps their link.
Ordinary product writes keep resource kind immutable; the database cleanup trigger also removes a
link if a stored person resource changes to another kind. The scheduling graph uses database
triggers to reject cross-company references; control links are instead validated transactionally.
Imports preserve valid links and check their references in the import transaction. Archived and
anonymised resources and their links remain stored.

## Known accepted limits

- There is no administrative password reset or session revocation for another member.
- Identities are never merged by email.
