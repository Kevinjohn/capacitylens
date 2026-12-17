# US-INS-27 — Verify and hand over a running installation

As a hosting operator, I want to confirm that the service keeps the Owner's changes and has a usable backup so that the team can start work with a clear recovery plan.

**Status:** Operator
**Access:** Hosting operator with the service environment and backup storage, working with the first company Owner.
**Entry:** After installation → public HTTPS address → service checks and first Owner setup
**Documentation:** [Verify and hand over](../../docs/self-hosting/verify-and-hand-over.md)
**Source:** [Health probes](../../../apps/backend/app/controllers/health_checks_controller.ts) · [Scheduled backup](../../../apps/backend/providers/backup_provider.ts)

## Acceptance criteria

- Check `/health/live` and `/health/ready` over the public HTTPS address. Investigate failed responses before proceeding. A healthy empty database does not prove that setup or a backup succeeded.
- Give the unused setup link privately to the first Owner. Once the company exists, have the Owner save a harmless schedule change. Restart the service, sign in again if required and verify the saved change is still there.
- Check for a completed backup, keep a protected off-host copy and validate recovery on a separate path. If any check fails, keep the original data and resolve the failure before handover.
- Verify email delivery if the team will rely on it. Agree who owns upgrades, backups, monitoring and mail. Give the Owner the public address, setup guide and a support contact.

## User flow

```mermaid
flowchart TD
  probes["Check the public service"] -->|Unhealthy| investigate["Resolve the failure before handover"]
  probes -->|Healthy| setup["First Owner completes setup and saves a schedule change"]
  setup --> restart["Restart and check the saved change"]
  restart -->|Missing| investigate
  restart -->|Present| backup["Check a protected backup and test recovery separately"]
  backup -->|Failed| investigate
  backup -->|Verified| mail{"Will the team rely on email?"}
  mail -->|Yes| check["Confirm an invitation arrives"]
  check -->|Failed| investigate
  check -->|Arrived| agree["Agree maintenance responsibilities and share support details"]
  mail -->|No| agree
```

## Code flow

The operator coordinates these checks. Each linked journey owns its transaction and recovery.

```mermaid
flowchart TD
  probe["HealthChecksController.live and ready"] --> db["DatabaseReadinessCheck.run checks connectivity and remembered schema result"]
  db -->|Failed| hold["Stop handover and investigate"]
  db -->|Healthy| owner["US-INS-01 hands off to first-company setup"]
  owner --> save["Owner saves a booking through the planning mutation route"]
  save -->|Refused or uncertain| hold
  save -->|Committed| read["After restart, PlanningService.readPlanning reads persisted rows"]
  read -->|Missing or failed| hold
  read -->|Confirmed| restore["US-INS-05 verifies a bundle and US-INS-06 stages a separate copy"]
  restore -->|Failed| hold
  restore -->|Verified| finish["Operator checks any required mail delivery and agrees handover"]
```

**Code references:** [HealthChecksController](../../../apps/backend/app/controllers/health_checks_controller.ts) · [DatabaseReadinessCheck](../../../apps/backend/app/services/health/database_readiness_check.ts) · [First setup](US-INS-01-install-one-agency.md#code-flow) · [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) · [Verify a bundle](US-INS-05-create-backup.md#code-flow) · [Stage recovery](US-INS-06-restore-backup.md#code-flow) · [Invite a teammate](../team/US-TEAM-02-invite-member.md#code-flow)
