# US-INS-04 — Upgrade a supported installation

As a hosting operator, I want to upgrade a supported installation so that the service runs a new release without losing its database.

**Status:** Operator
**Access:** Hosting operator with the service stopped and access to its release, database and private environment.
**Entry:** Tagged stable release → `app:upgrade`
**Documentation:** [Upgrades](../../docs-src/self-hosting/upgrades.md#upgrade-to-a-new-tag)
**Source:** [app_upgrade.ts](../../apps/backend/commands/app_upgrade.ts); [schema_integrity_service.ts](../../apps/backend/app/services/schema_integrity_service.ts)

## Acceptance criteria

- For a supported stable-to-stable upgrade, stop the service, fetch and build the tagged release, then run `app:upgrade` from its build directory as the service user with the service environment. The database and backup directory stay outside the release.
- When a non-empty existing database has pending migrations, `app:upgrade` creates and verifies a pre-upgrade backup before running migrations through Lucid. A fresh empty database is initialized through its migrations without a pre-upgrade backup. A database with no pending migrations gets no pre-upgrade backup and does not trigger a retention prune. A successful command checks that every migration shipped in the build is recorded.
- A backup, migration or migration-record failure leaves the service stopped. Preserve the source database and recovery files, resolve the reported problem, and do not start the new release until the command succeeds.
- Earlier beta and alpha databases cannot be upgraded in place. Start a fresh installation and, for beta planning, follow [the beta restore journey](US-INS-03-restore-beta-planning.md).
- After success, start the service, check readiness and retain recovery files until sign-in, reads, writes and backup checks pass. Review the release's proxy configuration separately if nginx is used.

## User flow

```mermaid
flowchart TD
  stop["Stop the service and read release notes"] --> build["Fetch and build a supported stable release"]
  build --> upgrade["Run app:upgrade with the service environment"]
  upgrade -->|Fresh empty database| initialize["Initialize database through migrations; no pre-upgrade backup"]
  upgrade -->|Existing database with pending migrations| backup["Create and verify pre-upgrade backup, then migrate"]
  upgrade -->|Existing database, no pending migrations| check["Check shipped migration journal entries; no backup or prune"]
  initialize -->|Migrations succeed| check
  backup -->|Backup or migration fails| held["Keep service stopped; preserve database and recovery files"]
  backup -->|Migration succeeds| check
  check -->|Journal mismatch or failure| held
  check -->|Success| start["Start service and check readiness"]
  start --> verify["Verify sign-in, reads, writes and backups before retiring recovery files"]
```

## Code flow

```mermaid
flowchart TD
  operator["Operator runs app:upgrade"] --> command["AppUpgrade.run invokes DbUpgrade.run with --no-schema-generate"]
  command -->|Package failure| failed["Return failure; operator keeps service stopped"]
  command -->|Fresh empty database| initialize["Lucid initializes shipped migrations without a pre-migration bundle"]
  command -->|Existing database with pending migrations| backup["DbUpgrade creates and verifies a pre-migration bundle"]
  command -->|Existing database with no pending migrations| noPending["Skip pre-migration backup and retention prune"]
  noPending --> journal["Check the migration journal against shipped migrations"]
  initialize -->|Succeeded| journal
  backup -->|Backup failure| failed
  backup -->|Verified| migrate["Lucid applies pending migrations"]
  migrate -->|Failure| failed
  migrate -->|Success| journal
  journal -->|Missing table or unrecorded migration| failed
  journal -->|All shipped migrations recorded| ready["Command succeeds; operator may start service"]
```

**Code references:** [Upgrades guide](../../docs-src/self-hosting/upgrades.md#upgrade-to-a-new-tag) · [AppUpgrade](../../apps/backend/commands/app_upgrade.ts#L8) · [SchemaIntegrityService](../../apps/backend/app/services/schema_integrity_service.ts#L38) · [db:upgrade registration](../../apps/backend/adonisrc.ts#L28) · [DbUpgrade.run v0.11.0](https://github.com/Kevinjohn/oss-adonisjs-sqlite-backup/blob/v0.11.0/commands/db_upgrade.ts)
