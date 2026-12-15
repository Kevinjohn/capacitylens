# US-NAV-10 — Sign in with a password

As a person with an existing password, I want to sign in so that I can reach the next access step or my company.

**Status:** Current

**Access:** Signed-out people with existing credentials. Confirmation, admission, membership and setup govern the next screen.

**Entry:** Sign-in screen after a signed-out session result

**Documentation:** [Account](../../docs/using/account.md)

**Source:** [SignInScreen.tsx](../../../apps/frontend/src/auth/SignInScreen.tsx)

## Acceptance criteria

| Field    | Control        | Required/default/conditions                                                                                                                                                                            |
| -------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Email    | Email input    | Initially blank with email autofill and initial focus when enabled. Required valid normalized address up to 254 UTF-8 bytes                                                                            |
| Password | Password input | Initially blank with current-password autofill. Required. The browser rejects submission above 256 UTF-16 code units and shows feedback. The server verifies the password against the sign-in identity |

- The sign-in wall opens ordinary addresses when signed out. The three [fixed emailed-link paths](../REFERENCE.md#emailed-account-links) can open their own screens instead, including when a link is missing its proof. Old token-in-path reset or confirmation links go to sign-in.
- Before the first identity exists, the sign-in card offers setup-link guidance in place of its credential and password-recovery controls.
- **Sign in** is disabled while busy. Validation, sign-in refusal, rate limit and server or network failures can leave an error on the form and allow another attempt.
- The screen has a clear heading, one form surface and a full-width primary **Sign in** action. Setup and service notices remain ahead of the form when present.
- Successful credential submission reloads the page for a new session check. An unconfirmed email address, missing admission or membership, or required first-company setup opens the corresponding step before company content.
- A session ends after 14 days without use or 90 days after sign-in. Signing in still accepts an existing password; the common-password and account-context screening applies when setting a new one.
- When the signed-out answer offers open sign-up, **Need an account? Create one** switches the card to [Create my account without an invitation](../account/US-ACCOUNT-10-open-sign-up.md). It never appears before the first identity exists.
- Password recovery is available when the sign-in state enables it. See [Reset a forgotten password](../account/US-ACCOUNT-03-password-reset.md) and [Sign out](../account/US-ACCOUNT-04-sign-out.md) for their own actions.

## User flow

```mermaid
flowchart TD
  ENTRY{"Open a fixed invitation, reset or confirmation address?"} -->|Yes| LINK["Open the applicable emailed-link screen"]
  ENTRY -->|No| OPEN{"Is there an existing sign-in identity?"} -->|Setup link needed| NOTICE["Read the setup-link guidance"]
  OPEN -->|Sign in available| ENTER["Enter Email and Password on the sign-in screen"]
  ENTER --> SUBMIT["Select Sign in"]
  ENTER -->|Need an account? Create one, when offered| CREATE["Create an account without an invitation"]
  SUBMIT -->|Invalid input, credential refusal, rate limit or request failure| ERROR["Read the form error and try again"]
  SUBMIT -->|Follow-up failed after session creation| POSTERROR["A form error can still appear after sign-in was registered"]
  ERROR --> ENTER
  SUBMIT -->|Accepted| RELOAD["Page reloads and checks session"]
  RELOAD -->|Could not check session| RETRY["Select Try again to check the session"]
  RETRY --> RELOAD
  RELOAD -->|No valid session| ENTER
  RELOAD -->|Email, admission or membership step pending| ACCESS["Follow the access screen"]
  RELOAD -->|Initial setup required| SETUP["Set up your company"]
  RELOAD -->|Company access allowed| APP["Continue to company entry"]
```

## Code flow

```mermaid
flowchart TD
  GATE{"SignInGate calls resolvePublicAuthEntry on pathname"} -->|Exact reset path| RESET["Mount reset route outside the signed-in auth context"]
  GATE -->|Exact invitation or confirmation path| PUBLIC["Mount public route with the signed-out auth context"]
  GATE -->|Ordinary, nested or old token-path address| VIEW{"SignInGate passes needsSetup to SignInScreen"} -->|Setup link needed| NOTICE["SignInNotices shows setup-link guidance"]
  VIEW -->|Sign in available| FORM["SignInView renders SignInForm"]
  FORM -->|allowOpenSignUp| TOGGLE["ModeToggle offers SignUpForm"]
  FORM --> VALID{"PasswordForm and usePasswordSignIn check input"}
  VALID -->|Invalid| ERROR["Show associated sign-in error"]
  VALID -->|Allowed| API["authApi.signIn.email posts credentials"]
  API -->|Transport failure| ERROR
  API --> SERVER["SessionController.store validates input and calls SessionService.signIn"]
  SERVER -->|Invalid or refused| ERROR
  SERVER --> KIT["SessionService.signIn delegates to PasswordSignInService.signInWithPassword, which calls Account Kit authentication.login with signIn.session.forRequest()"]
  KIT -->|Credential refusal or rate limit| ERROR
  KIT -->|Sign-in registered| ACTOR["Limited withActor verifies actor, optionally observes member sign-in and builds user response"]
  ACTOR -->|Follow-up failed after creating session| ERROR
  ACTOR -->|Accepted| RELOAD["SignInGate onSignedIn reloads document"]
  RELOAD --> BOOT{"AuthProvider boot query calls fetchBootstrapAuthStatus for GET /api/v1/bootstrap"}
  BOOT -->|Signed out| GATE
  BOOT -->|Read could not be resolved| RETRY["AuthError offers Try again"]
  RETRY --> BOOT
  BOOT -->|Limited gate| LIMITED["Render AccessScreen"]
  BOOT -->|Setup required| SETUP["Render CompanySetup"]
  BOOT -->|Passed| APP["Mount RouterProvider and continue to company entry"]
```

See [Check the current session](../account/US-ACCOUNT-08-session-verification.md#code-flow) for the session and projection read, [Account admission](../REFERENCE.md#account-admission) for the access gates and [Wait for the requested page](US-NAV-03-loading-gate.md#code-flow) for company entry.

**Code references:** [Exact public entry matchers](../../../apps/frontend/src/auth/authEntryRoute.ts#L21) · [SignInGate](../../../apps/frontend/src/auth/AuthProvider.tsx#L243) · [session_controller.ts:24](../../../apps/backend/app/controllers/session_controller.ts#L24) · [session validator](../../../apps/backend/app/validators/session.ts#L11) · [auth routes](../../../apps/backend/start/routes/auth.ts#L15) · [AuthProvider.tsx:103](../../../apps/frontend/src/auth/AuthProvider.tsx#L103) · [fetchBootstrapAuthStatus](../../../apps/frontend/src/auth/fetchAuthStatus.ts#L105) · [Bootstrap route](../../../apps/backend/start/routes/bootstrap.ts#L8) · [BootstrapController](../../../apps/backend/app/controllers/bootstrap_controller.ts#L16) · [SignInForm.tsx](../../../apps/frontend/src/auth/SignInForm.tsx#L46) · [usePasswordSignIn.ts](../../../apps/frontend/src/auth/usePasswordSignIn.ts#L9) · [session_service.ts](../../../apps/backend/app/services/auth/session_service.ts#L94) · [password_sign_in_service.ts](../../../apps/backend/app/services/auth/password_sign_in_service.ts#L49) · [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L258) · [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L358) · [password_sessions.spec.ts](../../../apps/backend/tests/functional/auth/password_sessions.spec.ts#L143)
