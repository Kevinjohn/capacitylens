# US-INS-08 — Recover first-company setup

As a hosting operator, I want to initialize the first company for an existing admitted identity when browser setup cannot proceed so that the empty installation can be used.

**Status:** Operator
**Access:** Hosting operator who confirms the service is stopped; an existing native-password identity must have a confirmed email and be admitted.
**Entry:** `company:initialize <email> <company-name> --confirm-server-stopped`
**Documentation:** [First-company setup recovery](../../docs/self-hosting/faq.md#who-creates-the-first-company)
**Source:** [company_initialize.ts](../../../apps/backend/commands/company_initialize.ts); [CompanyInitializationService](../../../apps/backend/app/services/operator/company_initialization_service.ts); [parseUserName](../../../packages/shared/src/lib/strings.ts)
**Coverage:** [company_initialize_command.spec.ts](../../../apps/backend/tests/unit/company_initialize_command.spec.ts)

## Acceptance criteria

- Use this stopped-server recovery only when browser setup is unavailable. The command accepts an existing Owner email, company name and `--confirm-server-stopped`; it creates no identity, credential, invitation, admission record or membership approval.
- The installation must have no company and no membership row. The selected identity must exist, use a local password, have a confirmed email and already be admitted. Unlike browser setup, this operator route does not require that it be the only identity. The operator flag records confirmation; the shared operator database guard checks its configured single-connection SQLite pool, an existing on-disk database and an exclusive SQLite lock, not process liveness.
- The company name is required and limited to 1–100 Unicode code points. Initial settings use Monday as the week start and `Etc/GMT` as the time zone; the command offers no calendar arguments. These week-start and time-zone values are frozen from ordinary company edits. On success the existing native identity receives the Owner grant; the identity and its admission are not changed.
- Invalid inputs, a populated installation or an ineligible identity are refused without creating company access. Continue with normal sign-in and verify the first company after success.

## User flow

```mermaid
flowchart TD
  blocked["Browser setup cannot choose an identity"] --> stop["Stop service and run company:initialize with email, company name and --confirm-server-stopped"]
  stop -->|Refused or invalid| noChange["Read failure; no company access is created"]
  stop -->|Accepted| owner["Existing admitted identity becomes Owner of the initial company"]
  owner --> verify["Start service, sign in and verify company access"]
```

## Code flow

```mermaid
flowchart TD
  command["CompanyInitialize accepts email, companyName and --confirm-server-stopped"] --> guard["OperatorDatabase checks operator confirmation, configured SQLite pool and on-disk database; normalize email and parse company name"]
  guard -->|Invalid| refuse["Report refusal without writing"]
  guard --> lock["OperatorDatabase.run takes SQLite exclusive lock; no process-liveness check"]
  lock -->|Busy or refused| refuse
  lock --> schema["SchemaIntegrityService checks migration journal"]
  schema -->|Failure| refuse
  schema --> tx["TransactionManager opens serialized transaction"]
  tx --> empty["Require no company and no membership row globally"]
  empty -->|Already has access| refuse
  empty --> identity["Require existing local-password identity, confirmed email and admission"]
  identity -->|Missing or ineligible| refuse
  identity -->|Eligible| create["InitialCompanyDefaultsService creates company and Owner access in transaction"]
  create --> committed["Commit first-company state with Monday and Etc/GMT defaults; identity and admission remain unchanged"]
```

See [ordinary first-company setup](../navigation/US-NAV-14-company-picker-setup.md) for the browser journey and [installation](US-INS-01-install-one-agency.md) for the usual first-Owner bootstrap.

**Code references:** [Command](../../../apps/backend/commands/company_initialize.ts#L8) · [CompanyInitializationService](../../../apps/backend/app/services/operator/company_initialization_service.ts#L35) · [OperatorDatabase in SQLite Backup v0.11.3](https://github.com/Kevinjohn/oss-adonisjs-sqlite-backup/blob/v0.11.3/src/operator.ts#L65) · [parseUserName](../../../packages/shared/src/lib/strings.ts#L82) · [InitialCompanyDefaultsService](../../../apps/backend/app/services/initial_company_defaults_service.ts#L22) · [Company initialize tests](../../../apps/backend/tests/unit/company_initialize_command.spec.ts#L11) · [FAQ](../../docs/self-hosting/faq.md#who-creates-the-first-company)
