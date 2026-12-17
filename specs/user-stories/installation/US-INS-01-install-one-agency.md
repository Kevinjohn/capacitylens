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

## Code flow

```mermaid
flowchart TD
  operator["Use the verified archive or source build with the service environment"] --> appUpgrade["Run AppUpgrade on the fresh database with service environment"]
  appUpgrade --> delegate["AppUpgrade.run calls db:upgrade with --no-schema-generate"]
  delegate -->|Failed| stopped["Exit with failure; operator keeps the service stopped"]
  delegate -->|Succeeded| journal["SchemaIntegrityService.assertSchemaIntegrity checks shipped migration names against recorded names"]
  journal -->|Failure| stopped
  journal -->|Success| service["Start the web service"]
  service --> ready["Hand off readiness checks to operator monitoring"]
  ready --> bootstrap["Run registered Account Admission admission:bootstrap with first identity email and optional --role"]
  bootstrap -->|Issue or replace| issued["Account Admission issues an unscoped invitation and saves its waiting approval atomically"]
  bootstrap -->|Cancel| cancelled["Remove only the waiting approval and report cancelled or none"]
  bootstrap -->|Refused| invalid["Report the operator error"]
  issued -->|Approval changed or follow-up failed| recovery["Check the committed outcome using US-INS-24"]
  issued -->|Printed with waiting approval| handoff["Deliver printed link privately; acceptance attaches approval to the new identity"]
  handoff -->|Admitted| setup["First-company setup creates the company and grants Owner"]
  handoff -->|Admission incomplete| limited["Show the applicable limited-access step"]
```

For an existing edge or a proxy on a separate host or container, see [Configure trusted proxy networking](US-INS-20-configure-trusted-proxy.md).

For a managed process, follow [managed hosting](../../docs/self-hosting/managed-vps/index.md). [Install with Compose](US-INS-26-compose-installation.md) covers the container route. [Verify and hand over](US-INS-27-verify-and-hand-over.md) covers the final checks. The [beta restore story](US-INS-03-restore-beta-planning.md) covers moving planning to a fresh installation. The [disposable demo](../data/US-DAT-06-seed-and-no-reseed.md) covers evaluation on temporary storage.

**Code references:** [Bootstrap recovery](US-INS-24-recover-bootstrap.md#code-flow) · [Native installation](../../docs/self-hosting/install-without-docker.md) · [Admission configuration](../../../apps/backend/config/admission.ts#L1) · [Ace registration](../../../apps/backend/adonisrc.ts#L36) · [app_upgrade.ts](../../../apps/backend/commands/app_upgrade.ts#L8) · [schema_integrity_service.ts](../../../apps/backend/app/services/schema_integrity_service.ts#L38) · [first_company_setup_controller.ts](../../../apps/backend/app/controllers/first_company_setup_controller.ts#L1)
