# US-ACCOUNT-10 — Create my account without an invitation

As a person without an invitation, I want to create my own account from the sign-in screen so that I can confirm my address, choose a password and ask for access.

**Status:** Current
**Access:** Signed-out person on an installation where the operator turned on `CAPACITYLENS_ALLOW_OPEN_SIGN_UP`, mail delivery is configured, an identity exists and the company exists.
**Entry:** [Sign-in screen](../navigation/US-NAV-10-sign-in-screen.md) → Need an account? Create one
**Documentation:** [Create an account](../../docs/sign-in/index.md#create-an-account)
**Source:** [SignInScreen.tsx](../../../apps/frontend/src/auth/SignInScreen.tsx); [SignUpForm.tsx](../../../apps/frontend/src/auth/SignUpForm.tsx); [new_account_controller.ts](../../../apps/backend/app/controllers/new_account_controller.ts)
**Coverage:** [open_sign_up.spec.ts](../../../apps/backend/tests/functional/auth/open_sign_up.spec.ts); [SignInScreen.test.tsx](../../../apps/frontend/src/auth/SignInScreen.test.tsx)

## Acceptance criteria

| Field | Control     | Required/default/conditions                                                                                                                                                                                                                                                                        |
| ----- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name  | Text input  | Required, initially blank with initial focus. Up to 100 Unicode code points after NFC and whitespace normalization (collapse runs and trim); empty values and disallowed characters are rejected rather than repaired or truncated. Ordinary punctuation and currency/math symbols remain allowed. |
| Email | Email input | Required, initially blank. Trimmed and lowercased; a valid address is at most 254 UTF-8 bytes.                                                                                                                                                                                                     |

- **Need an account? Create one** appears only when the signed-out answer carries `allowOpenSignUp`, and never while the first identity is still to be set up. It switches the card to **Create account** without the password fields or **Forgot password?**. **Already have an account? Sign in** switches back.
- The form never asks for a password and never signs anyone in. **Create account** is disabled during the request and **Creating your account…** is shown. A blank, overlong or disallowed name and an invalid address are reported before sending. An address that already has an account, a closed sign-up, unavailable mail and other refusals appear inline and leave the form open.
- An accepted request shows **Check your email. We've sent a link to {email} to confirm your address and choose your password.** with **Back to sign in**. If the account was created but the email could not be sent, the panel says so and points the person to **Forgot password?** on the sign-in screen; a password reset also confirms the address.
- The emailed link opens [Confirm my email address](US-ACCOUNT-07-confirm-email.md), where the person chooses their password for the first time. They then sign in and [request admission](../team/US-TEAM-05-request-admission.md) if still required. Confirmation can claim an unexpired invitation already waiting for that address and apply its admission and membership effects.

## User flow

```mermaid
flowchart TD
  signin["Sign-in screen"] -->|Need an account? Create one| form["Enter Name and Email and select Create account"]
  form -->|Already have an account? Sign in| signin
  form -->|Blank name, invalid address or refusal| error["Read the inline error and correct the form"]
  error --> form
  form -->|Accepted| sent["Check your email, then Back to sign in"]
  form -->|Created but email not sent| forgot["Use Forgot password? on the sign-in screen"]
  sent --> confirm["Open the emailed link and choose a password"]
  confirm --> again["Sign in with the chosen password"]
  again -->|Approval still needed| admission["Ask for access and wait for an Owner or Admin"]
  again -->|Already approved and admitted| continue["Continue to the company or remaining setup step"]
```

## Code flow

```mermaid
flowchart TD
  bootstrap["AuthProvider calls fetchBootstrapAuthStatus for GET /api/v1/bootstrap"] --> signedOut["BootstrapService.read returns signed-out bootstrap options"]
  signedOut --> options["SessionService.readSignInScreenOptions reads open-sign-up policy, mail, first-identity and company conditions"]
  options -->|All conditions pass| flag["Bootstrap returns allowOpenSignUp: true"]
  options -->|Any condition missing| none["No allowOpenSignUp; SignInScreen offers no sign-up"]
  flag --> parse["fetchBootstrapAuthStatus parses allowOpenSignUp; AuthProvider passes it to SignInScreen"]
  parse --> toggle["ModeToggle switches SignInView to SignUpForm when needsSetup is false"]
  toggle --> check["describeSignUpError checks name and address in the browser"]
  check -->|Invalid| inline["FieldError shows the message"]
  check -->|Valid| api["SignUpForm sends canonical name and email through authApi.signUp to NewAccountController.store"]
  api --> validate["signUpValidator applies accountEmail and shared displayName normalization"]
  validate --> closed{"Open sign-up allowed, company exists and mail configured?"}
  closed -->|No| refusal["E_SIGN_UP_CLOSED or E_MAIL_UNAVAILABLE"]
  closed -->|Yes| checkAgain["Account Kit invokes the first-company check in the registration transaction"]
  checkAgain -->|Company missing| refusal
  checkAgain -->|Company exists| register["Account Kit creates the unconfirmed identity with a discarded random password and attempts confirmation email after commit"]
  register -->|Address already registered| refusal
  register -->|Created, HTTP 202 verificationSent true| sent["SignUpForm shows Check your email"]
  register -->|Committed follow-up failed, HTTP 202 verificationSent false| unsent["SignUpForm shows the email-not-sent message"]
  refusal --> inline
  api -->|No response| inline
```

No session is created. See [Confirm my email address](US-ACCOUNT-07-confirm-email.md#code-flow) for the password the link sets, and [Account admission](../REFERENCE.md#account-admission) for what follows sign-in.

**Code references:** [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L77) · [fetchBootstrapAuthStatus](../../../apps/frontend/src/auth/fetchAuthStatus.ts#L105) · [Bootstrap route](../../../apps/backend/start/routes/bootstrap.ts#L8) · [BootstrapService signed-out response](../../../apps/backend/app/services/auth/bootstrap_service.ts#L60) · [SessionService.readSignInScreenOptions](../../../apps/backend/app/services/auth/session_service.ts#L100) · [authResponse.ts](../../../apps/frontend/src/auth/authResponse.ts#L47) · [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L211) · [SignInScreen.tsx](../../../apps/frontend/src/auth/SignInScreen.tsx#L98) · [ModeToggle](../../../apps/frontend/src/auth/SignInScreen.tsx#L134) · [SignUpForm.tsx](../../../apps/frontend/src/auth/SignUpForm.tsx#L21) · [parseUserName](../../../packages/shared/src/lib/strings.ts#L82) · [authApi.ts](../../../apps/frontend/src/auth/authApi.ts#L78) · [auth routes](../../../apps/backend/start/routes/auth.ts#L16) · [new_account_controller.ts](../../../apps/backend/app/controllers/new_account_controller.ts#L38) · [new_account.ts](../../../apps/backend/app/validators/new_account.ts#L15) · [displayName](../../../apps/backend/app/validators/request_rules.ts#L65) · [AccountRequestService.registerAccount](../../../apps/backend/app/services/account_kit/account_request_service.ts#L69) · [open_sign_up.spec.ts](../../../apps/backend/tests/functional/auth/open_sign_up.spec.ts#L119)
