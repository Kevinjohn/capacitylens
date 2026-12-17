# US-INS-07 — Recover a locked-out sole Owner password

As a hosting operator, I want to issue an audited password reset link for an eligible Owner so that the company can regain access when its sole Owner cannot use normal reset.

**Status:** Operator
**Access:** Hosting operator who confirms the service is stopped; target must have a local password and be the sole active Owner of at least one company.
**Entry:** `owner:reset-password <email> --confirm-server-stopped`
**Documentation:** [Recover a sole Owner's local password](https://kevinjohn.github.io/capacitylens/self-hosting/backups-and-restore.html#recover-a-sole-owner-s-local-password)
**Source:** [owner_reset_password.ts](../../../apps/backend/commands/owner_reset_password.ts); [OwnerRecoveryService](../../../apps/backend/app/services/operator/owner_recovery_service.ts)
**Coverage:** [owner_reset_command.spec.ts](../../../apps/backend/tests/unit/owner_reset_command.spec.ts)

## Acceptance criteria

- Run the command with the Owner email and `--confirm-server-stopped`; the flag is required. The service checks database ownership, schema integrity and an eligible sole active Owner with a local password. It does not change the credential itself.
- The flag records operator confirmation; `OperatorDatabase.databasePath` requires the configured single-connection SQLite pool and an existing on-disk database, and `OperatorDatabase.run` acquires SQLite's exclusive lock. This does not inspect process liveness.
- The command issues a single-use Account Kit password-reset link, then records an audit event for each eligible sole-owner company before printing the link. Deliver the printed link privately. If the audit fails, the link is not disclosed and expires.
- Invalid, ineligible or refused targets produce a bounded failure without revealing account details or a reset link. Normal in-product or email reset remains the preferred route when available.

## User flow

```mermaid
flowchart TD
  stopped["Stop service and run owner:reset-password with Owner email and --confirm-server-stopped"] -->|Eligible| issue["Issue single-use reset link and record recovery audit"]
  stopped -->|Invalid, ineligible or database failure| refuse["Read bounded failure; no link is shown"]
  issue -->|Audit succeeds| deliver["Privately deliver printed link to Owner"]
  issue -->|Audit fails| undisclosed["Do not disclose link; it expires"]
  deliver --> reset["Owner follows link and chooses a new password"]
```

## Code flow

```mermaid
flowchart TD
  command["OwnerResetPassword accepts email and --confirm-server-stopped"] --> database["OperatorDatabase checks operator confirmation, configured SQLite pool and on-disk database"]
  database -->|Refused| failure["Report bounded command failure"]
  database --> email["OwnerRecoveryService.recover normalizes and checks the email"]
  email -->|Invalid| failure
  email -->|Valid| lock["OperatorDatabase.run takes SQLite exclusive lock; no process-liveness check"]
  lock -->|Busy or refused| failure
  lock --> schema["SchemaIntegrityService checks shipped migration journal"]
  schema -->|Failure| failure
  schema --> target["Require local-password identity and sole active Owner company"]
  target -->|Ineligible| failure
  target --> issue["Account Kit operator.resetLink issues printable single-use bearer"]
  issue --> audit["Write identity.owner_recovery_issued audit for each eligible company"]
  audit -->|Failure| undisclosed["Return failure without printing issued bearer"]
  audit -->|Success| print["Return and print link for private delivery"]
```

**Code references:** [Command](../../../apps/backend/commands/owner_reset_password.ts#L8) · [OwnerRecoveryService](../../../apps/backend/app/services/operator/owner_recovery_service.ts#L14) · [OperatorDatabase in SQLite Backup v0.11.3](https://github.com/Kevinjohn/oss-adonisjs-sqlite-backup/blob/v0.11.3/src/operator.ts#L65) · [Operator command tests](../../../apps/backend/tests/unit/owner_reset_command.spec.ts#L38) · [Backup and restore guide](https://kevinjohn.github.io/capacitylens/self-hosting/backups-and-restore.html#recover-a-sole-owner-s-local-password)
