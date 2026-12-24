# US-INS-01 — Install one agency instance

As a hosting operator, I want to install a release and establish its first Owner so that one agency can use a persisted service.

**Status:** Operator
**Access:** Hosting operator. The eligible admitted first identity completes browser setup and becomes Owner.
**Entry:** Tagged release, service configuration, fresh SQLite database, readiness check
**Documentation:** [Install](../../docs/self-hosting/install.md); [Native installation](../../docs/self-hosting/install-without-docker.md); [Configuration](../../docs/self-hosting/configuration.md)
**Source:** [adonisrc.ts](../../../apps/backend/adonisrc.ts); [admission.ts](../../../apps/backend/config/admission.ts); [app_upgrade.ts](../../../apps/backend/commands/app_upgrade.ts); [health.ts](../../../apps/backend/start/routes/health.ts)

## Acceptance criteria

- The operator [verifies and unpacks a Linux archive](US-INS-25-verify-linux-release.md) or builds a release tag, configures its private environment, SQLite path and HTTPS origin, then runs `app:upgrade` against the fresh database using the service environment and starts the service. In-place upgrades are a separate [operator action](US-INS-04-upgrade-release.md).
- The beta release line is a fresh-install baseline: do not run `app:upgrade` on a database created by an earlier beta or alpha. Install fresh and use [the beta planning restore](US-INS-03-restore-beta-planning.md) if planning data should move.
- After startup, check [readiness](US-INS-02-monitor-service-and-backups.md). Backups and recovery are separate actions: [create a backup](US-INS-05-create-backup.md), [prune old bundles](US-INS-11-prune-backups.md) and [restore a backup](US-INS-06-restore-backup.md).
- Run `admission:bootstrap <email>` as the service user with the application environment. It prints a one-time invitation link privately; the optional `--role` defaults to Owner. A repeat for the same unregistered address replaces its waiting approval and invitation. `--cancel` removes the waiting approval, while the link can still be accepted. The optional allowed-domain rule still applies. See [Replace a lost setup link or cancel its waiting approval](US-INS-24-recover-bootstrap.md).
- The recipient accepts the invitation and signs in if prompted, then creates the first company through browser setup. Invitation role is evidence only; company setup grants Owner. Link follows for [accepting an invitation](../team/US-TEAM-04-accept-invitation.md), [signing up](../account/US-ACCOUNT-06-sign-up.md) and [first-company setup](../navigation/US-NAV-14-company-picker-setup.md).
- If browser first-company setup cannot choose an identity because multiple identities exist, use the separate [first-company recovery](US-INS-08-recover-first-company.md).

## User flow

```mermaid
flowchart TD
  prepare["Unpack a verified archive or build the tag, then configure the service"] --> upgrade["Run app:upgrade on the fresh database"]
  upgrade -->|Failed| recovery["Keep service stopped and investigate the reported failure"]
  upgrade -->|Succeeded| start["Start service and check readiness"]
  start -->|Not ready or unreachable| health["Use operator monitoring checks to investigate"]
  start -->|Ready| bootstrap["Print first invitation link and send it privately"]
  bootstrap -->|Issued| setup["Recipient accepts invitation, signs in if prompted and creates the company"]
  bootstrap -->|Lost link or unwanted approval| recover["Review setup recovery and cancellation options"]
  bootstrap -->|Command failed| error["Read the operator error and resolve it"]
```
