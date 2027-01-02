# US-INS-09 — Approve an account from the operator command

As a hosting operator, I want to approve an eligible account when no Owner or Admin can decide so that the person can continue the normal access flow.

**Status:** Operator
**Access:** Hosting operator with the application environment. The target must be an eligible existing account.
**Entry:** `admission:approve <email>`
**Documentation:** [Sign-in and access](../../docs/sign-in/index.md#join-through-an-invitation); [Configuration](../../docs/self-hosting/configuration.md#sign-in)
**Source:** [admission.ts](../../../apps/backend/config/admission.ts); [startup_checks.spec.ts](../../../apps/backend/tests/functional/startup_checks.spec.ts); [ApproveAdmission.run v0.13.0](https://github.com/Kevinjohn/oss-adonisjs-account-admission/blob/v0.13.0/commands/approve.ts)
**Coverage:** [startup_checks.spec.ts](../../../apps/backend/tests/functional/startup_checks.spec.ts#L118-L154)

## Acceptance criteria

- Use `admission:approve <email>` when an existing account needs approval and no Owner or Admin can provide it. The command takes the account email; it does not create an identity or set a password.
- The approval is admission evidence only. It does not create company membership or a resource link. The person signs in and selects **Join company** if they have no membership. This works only while the installation has one company; with more than one, joining is refused with 409 because the approval names no company. The person is then already approved, so they are not listed under **Waiting for approval** and an Owner or Admin's **Approve** is refused. `admission:revoke <email>` withdraws the approval, and the person moves to **Needs re-approval**, where a company can approve them. It refuses a person with any membership, active or suspended: [Suspend](../team/US-TEAM-14-suspend-member.md) is the only way to cut off a member. An Owner or Admin still needs to link them to a schedulable person.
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
  signIn -->|No membership, one company| join["Select Join company"]
  signIn -->|No membership, several companies| refused["Joining is refused; the operator runs admission:revoke and an Owner or Admin approves the person"]
  join --> link["Owner/Admin links member to a scheduled person if needed"]
```
