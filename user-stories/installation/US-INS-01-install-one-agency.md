# US-INS-01 — Install and upgrade one agency instance

As a hosting operator, I want to install and upgrade the release so that one agency can use a persisted service.

**Status:** Operator
**Access:** Hosting operator. The eligible admitted first identity completes browser setup and becomes Owner.
**Entry:** Tagged release, service configuration, upgrade command and readiness check
**Documentation:** [Install](../../docs-src/self-hosting/install.md); [Native installation](../../docs-src/self-hosting/install-without-docker.md); [Upgrades](../../docs-src/self-hosting/upgrades.md)
**Source:** [adonisrc.ts](../../apps/backend/adonisrc.ts); [app_upgrade.ts](../../apps/backend/commands/app_upgrade.ts); [health.ts](../../apps/backend/start/routes/health.ts)

## Acceptance criteria

- In the native guide, the operator builds the tagged release, configures its private environment, SQLite path and HTTPS origin, and runs `app:upgrade` using the service environment. A fresh database is initialised. For an existing database with pending migrations, the command verifies a pre-migration backup before running them.
- The beta release line is a fresh-install baseline: do not run `app:upgrade` on a database created by an earlier beta or alpha. Create a fresh installation and Owner, then [restore planning from the full beta export](../data/US-DAT-02-import-json.md). The supported in-place upgrade steps apply from the first stable release onward.
- A backup, migration or migration-record failure stops the upgrade and the operator keeps the service stopped for recovery. The migration check confirms that the running build's migration names are recorded.
- After startup, use [the monitoring checks](US-INS-02-monitor-service-and-backups.md) to verify readiness and backup outcomes. Scheduling requires a configured local backup directory.
- With a local backup directory configured, the web provider takes a backup at startup and once each day. After a successful backup it asks the backup package to prune cooperatively; retention failures are logged and do not turn an already-created backup into a failed result.
- To start a new installation, the registered Account Admission command `admission:bootstrap` takes the first identity's email and an optional `--role` (defaults to Owner). Running it again for the same unregistered address replaces the waiting approval and invitation. `--cancel` removes the waiting approval; the invitation link can still be accepted without it. The command issues an unscoped invitation and records approval awaiting that recipient in the same transaction. The operator gives the printed link to the recipient privately. The recipient [opens the link](../team/US-TEAM-04-accept-invitation.md), [accepts it](../account/US-ACCOUNT-06-sign-up.md) and signs in if prompted. Acceptance attaches the stored approval to the new identity. The optional domain restriction still applies. That role is invitation evidence only; company setup is what grants Owner. The recipient then follows [first-company setup](../navigation/US-NAV-14-company-picker-setup.md).

## User flow

```mermaid
flowchart TD
  prepare["Prepare tagged release and service environment"] -->|Beta database| fresh["Do not upgrade it: install fresh, create the new Owner, then use US-DAT-02 to restore a full v2 export from the source Owner"]
  prepare -->|Fresh database or supported stable upgrade| upgrade["Run app:upgrade with the service stopped"]
  upgrade -->|Existing database, migrations pending| backup["Back up existing database before applying migrations"]
  upgrade -->|Fresh database or nothing pending| migrate["Initialise or migrate the database and check migration records"]
  backup --> migrate
  backup -->|Backup failed| recovery["Keep service stopped and follow upgrade recovery"]
  migrate -->|Migration or journal check failed| recovery
  migrate -->|Succeeded| start["Start service and check readiness"]
  start -->|Not ready or unreachable| health["Use operator monitoring checks to investigate"]
  start -->|Ready on existing installation| use["Resume service after monitoring checks"]
  start -->|Ready on first installation| invite["Print first invitation link and send it privately"]
  invite -->|Issued| setup["Recipient accepts invitation, signs in if prompted and creates the company"]
  invite -->|Command failed| error["Read the operator error and resolve it"]
```

For the beta branch, follow [US-DAT-02](../data/US-DAT-02-import-json.md) to preview and apply the source export in the fresh installation.

## Code flow

```mermaid
flowchart TD
  operator["Follow the release upgrade policy"] -->|Earlier beta or alpha database| unsupported["Do not run app:upgrade; install fresh and hand off planning restore to US-DAT-02"]
  operator -->|Fresh database or supported stable upgrade| appUpgrade["Run AppUpgrade with service environment"]
  appUpgrade --> delegate["AppUpgrade.run calls db:upgrade with --no-schema-generate"]
  delegate -->|Failed| stopped["Exit with failure; operator keeps the service stopped"]
  delegate -->|Non-empty file database with pending migrations| preMigration["DbUpgrade creates and verifies a pre-migration bundle"]
  delegate -->|Empty database or nothing pending| migrate["Run forward migrations through Lucid"]
  preMigration -->|Verified| migrate
  preMigration -->|Failed| stopped
  migrate -->|Failed| stopped
  migrate -->|Succeeded| journal["SchemaIntegrityService.assertSchemaIntegrity checks shipped migration names against recorded names"]
  journal -->|Failure| stopped
  journal -->|Success| service["Start the web service"]
  service --> ready["Hand off readiness and backup checks to operator monitoring"]
  service -->|Local backup directory configured| scheduler["BackupProvider creates an immediate backup and schedules daily runs"]
  scheduler -->|Backup created| retention["Request cooperative retention pruning; log any failed removals"]
  ready -->|New installation| bootstrap["Ace runs the registered Account Admission admission:bootstrap command with the documented inputs"]
  bootstrap -->|Issue or replace| issued["Account Admission issues an unscoped invitation and saves its waiting approval atomically"]
  bootstrap -->|Cancel| cancelled["Remove only the waiting approval and report cancelled or none"]
  bootstrap -->|Refused| invalid["Report the operator error"]
  issued --> handoff["Deliver the printed link privately; acceptance attaches approval to the new identity"]
  handoff -->|Admitted| setup["Hand off to first-company setup for Owner grant"]
  handoff -->|Admission incomplete| limited["Show the applicable limited access step"]
```

The [tagged container guide](../../docs-src/self-hosting/install-with-docker.md) covers the container route. The [beta restore journey](../data/US-DAT-02-import-json.md) covers moving planning to a fresh installation. The [disposable demo](../data/US-DAT-06-seed-and-no-reseed.md) covers evaluation on temporary storage.

## Other operator actions

- [List, verify or create a manual backup](../../docs-src/self-hosting/backups-and-restore.md#scheduled-and-manual-bundles). A verified bundle is a recovery point; [monitoring](US-INS-02-monitor-service-and-backups.md) checks readiness separately from backup health.
- [Stage and validate a restore](../../docs-src/self-hosting/backups-and-restore.md#restore-a-bundle). Stage to an unused path with no sidecars. Select it in the service configuration, upgrade and verify the company before resuming use. Keep the prior database during recovery.
- [Recover the password of a locked-out sole Owner](../../docs-src/self-hosting/backups-and-restore.md#recover-a-sole-owners-local-password). `owner:reset-password` takes the Owner email and `--confirm-server-stopped`. The command issues a one-use link and records the recovery before printing it. If audit fails after issuance, the link remains undisclosed and expires.
- [Recover first-company setup](../../docs-src/self-hosting/faq.md#who-creates-the-first-company) with `company:initialize` using an existing admitted identity's email, company name and `--confirm-server-stopped`. This is for an empty installation where browser setup is unavailable.
- [Approve an existing account](../../docs-src/sign-in/index.md#join-through-an-invitation) via `admission:approve` when no Owner or Admin can. The person still needs a verified address and must [join the company](../account/US-ACCOUNT-09-limited-access.md) if no membership exists. Invitation evidence is optional, so `admission:grant-invitation` is disabled.
- [Replace a disposable installation](../../docs-src/self-hosting/backups-and-restore.md#replace-an-installation) via `app:reset`. Supply an unused destination with no sidecars, `--confirm-server-stopped` and `--disposable` in a non-production installation. Switch the service path only after success. On failure preserve the verified recovery files and partial destination.

The stopped-server flag records the operator's confirmation. The product also checks its database ownership conditions. See [Operator actions](../REFERENCE.md#operator-actions) for command boundaries.

**Code references:** [Beta and stable upgrade policy](../../docs-src/self-hosting/upgrades.md#upgrade-to-a-new-tag) · [Beta planning restore](../../docs-src/self-hosting/upgrades.md#restore-beta-planning-into-a-fresh-installation) · [Ace registration](../../apps/backend/adonisrc.ts#L28) · [app_upgrade.ts](../../apps/backend/commands/app_upgrade.ts#L13) · [schema_integrity_service.ts](../../apps/backend/app/services/schema_integrity_service.ts#L38) · [backup_provider.ts](../../apps/backend/providers/backup_provider.ts#L45) · [backup_provider.ts:runBackup](../../apps/backend/providers/backup_provider.ts#L91) · [company_initialize.ts](../../apps/backend/commands/company_initialize.ts#L8) · [owner_recovery_service.ts](../../apps/backend/app/services/operator/owner_recovery_service.ts#L47) · [installation_reset_service.ts](../../apps/backend/app/services/operator/installation_reset_service.ts#L48)
