# US-INS-09 — Approve an account from the operator command

As a hosting operator, I want to approve an eligible account when no Owner or Admin can decide so that the person can continue the normal access flow.

**Status:** Operator
**Access:** Hosting operator with the application environment. The target must be an eligible existing account.
**Entry:** `admission:approve <email>`
**Documentation:** [Sign-in and access](../../docs/sign-in/index.md#join-through-an-invitation); [Configuration](../../docs/self-hosting/configuration.md#sign-in)
**Source:** [admission.ts](../../../apps/backend/config/admission.ts); [startup_checks.spec.ts](../../../apps/backend/tests/functional/startup_checks.spec.ts); [ApproveAdmission.run v0.10.5](https://github.com/Kevinjohn/oss-adonisjs-account-admission/blob/v0.10.5/commands/approve.ts)
**Coverage:** [startup_checks.spec.ts](../../../apps/backend/tests/functional/startup_checks.spec.ts#L118-L154)

## Acceptance criteria

- Use `admission:approve <email>` when an existing account needs approval and no Owner or Admin can provide it. The command takes the account email; it does not create an identity or set a password.
- The approval is admission evidence only. It does not create company membership or a resource link. The person signs in and selects **Join company** if they have no membership; an Owner or Admin still needs to link them to a schedulable person.
- The command records operator approval if approval is required and the account can be resolved. It does not first test the configured email-domain or verification requirements; either can still block the account's later admission check. The registered `admission:grant-invitation` command refuses because this installation does not require invitation evidence.
- If the target is refused, resolve the admission reason or ask an Owner/Admin to use the ordinary **Waiting for approval** flow where available.

## User flow

```mermaid
flowchart TD
  need["Person needs operator approval and no Owner/Admin can decide"] --> approve["Operator runs admission:approve with account email"]
  approve -->|Approval disabled, missing account, already approved or transition refused| resolve["Read refusal; no approval is recorded"]
  approve -->|Approval recorded| check["Later admission check evaluates remaining requirements"]
  check -->|Domain or verification requirement fails| resolveAccess["Resolve that requirement before sign-in can continue"]
  check -->|Admitted| signIn["Person signs in and checks access"]
  signIn -->|Already a member| company["Open company with current membership"]
  signIn -->|No membership| join["Select Join company"]
  join --> link["Owner/Admin links member to a scheduled person if needed"]
```

## Code flow

```mermaid
flowchart TD
  operator["ApproveAdmission.run passes the positional email as { email } into applyOperatorDecision"] --> required["requireApproval checks approval configuration"]
  required -->|Disabled| error["Command reports refusal"]
  required -->|Enabled| lock["lockSubject normalizes and locks subject; resolve existing user"]
  lock -->|Invalid email or unknown account| error
  lock --> transition["applyTransition({ kind: 'operator' }) records approval"]
  transition -->|Already approved or transition refused| error
  transition -->|Accepted| cleanup["Delete stale bootstrap approvals and capture notification inside the transaction"]
  cleanup --> commit["Commit operator decision, then notify and report the result"]
  commit --> noMembership["No company membership or resource link is created"]
  noMembership --> next["Later admission still checks domain and verification; then company access or Join company"]
```

For the person's subsequent access, see [limited access and joining](../account/US-ACCOUNT-09-limited-access.md) and [member-to-resource linking](../team/US-TEAM-07-link-resource.md).

**Code references:** [Admission configuration](../../../apps/backend/config/admission.ts#L1) · [Operator approval test](../../../apps/backend/tests/functional/startup_checks.spec.ts#L118-L154) · [ApproveAdmission.run v0.10.5](https://github.com/Kevinjohn/oss-adonisjs-account-admission/blob/v0.10.5/commands/approve.ts) · [Sign-in guide](../../docs/sign-in/index.md#join-through-an-invitation) · [applyOperatorDecision and lockSubject v0.10.5](https://github.com/Kevinjohn/oss-adonisjs-account-admission/blob/v0.10.5/src/operator.ts) · [applyTransition v0.10.5](https://github.com/Kevinjohn/oss-adonisjs-account-admission/blob/v0.10.5/src/decisions.ts)
