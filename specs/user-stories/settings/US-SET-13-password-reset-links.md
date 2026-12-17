# US-SET-13 — Find password recovery at sign-in

As a person who has forgotten my password, I want to know whether I can request a reset link so that I can recover my sign-in.

**Status:** Current
**Access:** Signed-out people on installations with reset mail configured. The request is public. Reset requires the bearer.
**Entry:** Sign in → Forgot password?
**Documentation:** [Passwords and sessions](../../docs/sign-in/index.md#passwords-and-sessions)
**Source:** [SignInScreen.tsx](../../../apps/frontend/src/auth/SignInScreen.tsx); [fetchAuthStatus.ts](../../../apps/frontend/src/auth/fetchAuthStatus.ts)

## Acceptance criteria

- **Forgot password?** appears in password sign-in when the signed-out bootstrap response advertises that reset mail is configured. Before the first identity exists, setup guidance replaces password sign-in. Switching to Create account also hides the reset link. Selecting it reveals the **Email** field and **Email reset link**. See [Recover a forgotten password](../account/US-ACCOUNT-03-password-reset.md) for the request, reset fields and outcomes.

## User flow

```mermaid
flowchart TD
  open["Open password sign-in"] --> reset{"Is Forgot password? offered?"}
  reset -->|Yes| form["Select it to open the reset request form"]
  reset -->|No| unavailable["Sign-in has no reset link control"]
```

## Code flow

```mermaid
flowchart TD
  open["Open an ordinary page while signed out"] --> boot["AuthProvider calls fetchBootstrapAuthStatus for GET /api/v1/bootstrap"]
  boot --> source["BootstrapService returns signed-out options from SessionService.readSignInScreenOptions"]
  source --> gate["fetchBootstrapAuthStatus maps needsSetup and passwordResetEmail to SignInGate"]
  gate --> flag["SignInView checks the setup state, selected mode and reset-email availability"]
  flag -->|Identity exists, password mode and reset email enabled| form["Render ForgotPassword and open the request form on activation"]
  flag -->|Setup guidance, Create account or reset email disabled| skip["Omit the control"]
```

The form continues with [Recover a forgotten password](../account/US-ACCOUNT-03-password-reset.md#code-flow).

**Code references:** [BootstrapService](../../../apps/backend/app/services/auth/bootstrap_service.ts#L73) · [SessionService.readSignInScreenOptions](../../../apps/backend/app/services/auth/session_service.ts#L103) · [SignInGate](../../../apps/frontend/src/auth/AuthProvider.tsx#L245) · [fetchBootstrapAuthStatus](../../../apps/frontend/src/auth/fetchAuthStatus.ts#L54) · [SignInScreen.tsx](../../../apps/frontend/src/auth/SignInScreen.tsx#L97) · [ForgotPassword.tsx](../../../apps/frontend/src/auth/ForgotPassword.tsx#L41)
