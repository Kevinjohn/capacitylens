# US-NAV-14 — Set up and open the installation company

As an initial admitted person, I want to initialise the empty installation’s company so that the company can begin planning.

**Status:** Current

**Access:** Initial admitted identity only during empty-install setup; subsequent entry requires membership

**Documentation:** [Create Your Company](../../docs/owner/create-your-company.md)

**Entry:** Set up your company on an empty installation

**Source:** [CompanySetup.tsx](../../../apps/frontend/src/auth/CompanySetup.tsx)

## Acceptance criteria

The reminder below **Time zone** explains that neither calendar choice can be edited in Settings later. Both controls reference it.

| Field          | Control    | Required/default/conditions                                                   |
| -------------- | ---------- | ----------------------------------------------------------------------------- |
| Company name   | Text input | Required, initially blank. Normalized on submit, up to 100 Unicode characters |
| Week starts on | Select     | Monday or Sunday, defaults to Monday                                          |
| Time zone      | Select     | Supported time zones only. Defaults to GMT (`Etc/GMT`)                        |

- **Create company** is disabled for a blank name and all fields and both actions are disabled while **Creating company…** is shown.
- Successful creation creates the company and its first Owner. The session and company directory then determine the next screen. A successful creation can still require an inline page-refresh instruction when the session check returns no result or setup still appears required. A session error opens the outer **Try again** screen. For a concurrent setup conflict, another tab’s result is accepted only after verifying the caller owns the sole company and rechecking access. The calendar choices are fixed after ordinary setup.

## User flow

```mermaid
flowchart TD
  INVITE["Accept the operator’s bootstrap invitation and sign in"] --> FORM["Set up your company"]
  FORM -->|Sign out| OUT["Leave setup"]
  FORM --> SUBMIT["Enter company name and calendar choices, then select Create company"]
  SUBMIT -->|Invalid or refused| ERR["Read the setup error"]
  SUBMIT -->|Created or another tab created your sole Owner company| CHECK{"Session recheck after setup"}
  CHECK -->|Access allowed| COMPANY["Company entry loads; Schedule waits for the company date"]
  CHECK -->|Signed out or limited access| GATE["Follow the screen shown"]
  CHECK -->|Missing result or setup still required| RETRY["Follow the inline refresh message"]
  CHECK -->|Session error| AUTHERROR["Session error screen offers Try again"]
```

## Code flow

```mermaid
flowchart TD
  AUTH["AuthProvider sees companySetupRequired and mounts CompanySetup"] --> FORM{"Form action"}
  FORM -->|Sign out| LOGOUT["Run the sign-out journey"]
  FORM -->|Submit| PREP["CompanySetup validates normalized name and posts first-company setup"]
  PREP --> ACCESS["Admitted web_effective route checks access before controller"]
  ACCESS --> CTRL["FirstCompanySetupController validates request before withActor"]
  CTRL --> ELIGIBLE{"FirstCompanySetupService confirms eligible sole identity and empty installation?"}
  ELIGIBLE -->|Yes| CREATE["InitialCompanyDefaultsService atomically creates company, Internal client, Owner membership, revision and audit"]
  ELIGIBLE -->|No| CONFLICT["409: onConflict requires directory of exactly one company with caller as Owner"]
  CONFLICT -->|Directory request fails| VERIFY["CompanySetup shows the safe verification refresh message"]
  CONFLICT -->|No verified ownership| ERROR["CompanySetup shows the setup error"]
  CONFLICT -->|Verified Owner| CHECK["checkAuth must pass with companySetupRequired cleared"]
  CHECK --> BOOT["AuthProvider checkAuth calls fetchBootstrapAuthStatus for GET /api/v1/bootstrap"]
  BOOT -->|No result or setup still required| RETRY["CompanySetup shows a refresh instruction"]
  BOOT -->|Session error| AUTHERROR["AuthProvider renders AuthError with Try again"]
  BOOT -->|Passed, signed out or limited| GATE["AuthProvider renders the applicable next gate or company entry"]
  CREATE --> CREATED["onCreated runs checkAuth in report-error mode"]
  CREATED --> BOOT
  ACCESS -->|Refused| ERROR
  CTRL -->|Invalid| ERROR
  PREP -->|Validation or transport failure| ERROR
```

See [Wait for the requested page](US-NAV-03-loading-gate.md#code-flow) for entry into the selected company, and [Sign out](../account/US-ACCOUNT-04-sign-out.md#code-flow) for leaving setup.

**Code references:** [useCompanySummaries.ts:99](../../../apps/frontend/src/auth/useCompanySummaries.ts#L99) · [Calendar decisions](../../decisions.md#data-and-company-separation) · [CompanySetup.tsx](../../../apps/frontend/src/auth/CompanySetup.tsx#L31) · [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L392) · [fetchBootstrapAuthStatus](../../../apps/frontend/src/auth/fetchAuthStatus.ts#L105) · [Bootstrap route](../../../apps/backend/start/routes/bootstrap.ts#L8) · [BootstrapService](../../../apps/backend/app/services/auth/bootstrap_service.ts#L90) · [company.ts](../../../apps/backend/start/routes/company.ts#L12) · [first_company_setup_controller.ts](../../../apps/backend/app/controllers/first_company_setup_controller.ts#L14) · [first_company_setup_service.ts](../../../apps/backend/app/services/first_company_setup_service.ts#L9) · [initial_company_defaults_service.ts](../../../apps/backend/app/services/initial_company_defaults_service.ts#L24) · [initial_company_access_service.ts](../../../apps/backend/app/services/initial_company_access_service.ts#L17) · [first_company_setup.spec.ts](../../../apps/backend/tests/functional/auth/first_company_setup.spec.ts#L326)
