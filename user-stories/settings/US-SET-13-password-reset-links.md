# US-SET-13 — Find password recovery at sign-in

As a person who has forgotten my password, I want to know whether I can request a reset link so that I can recover my sign-in.

**Status:** Current
**Access:** Signed-out people on installations with reset mail configured. The request is public. Reset requires the bearer.
**Entry:** Sign in → Forgot password?
**Documentation:** [Passwords and sessions](../../docs-src/sign-in/index.md#passwords-and-sessions)
**Source:** [SignInScreen.tsx](../../apps/frontend/src/auth/SignInScreen.tsx); [authResponse.ts](../../apps/frontend/src/auth/authResponse.ts)

## Acceptance criteria

- **Forgot password?** appears when the sign-in response advertises reset-email availability. Selecting it reveals the **Email** field and **Email reset link**. See [Recover a forgotten password](../account/US-ACCOUNT-03-password-reset.md) for the request, reset fields and outcomes.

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
  source["readAuthResponse parses the sign-in reply"] --> flag["SignInScreen reads the reset-email availability flag"]
  flag -->|Enabled| form["Render ForgotPassword and open the request form on activation"]
  flag -->|Unavailable| skip["Omit the control"]
```

The form continues with [Recover a forgotten password](../account/US-ACCOUNT-03-password-reset.md#code-flow).

**Code references:** [authResponse.ts](../../apps/frontend/src/auth/authResponse.ts#L121) · [SignInScreen.tsx](../../apps/frontend/src/auth/SignInScreen.tsx#L83) · [ForgotPassword.tsx](../../apps/frontend/src/auth/ForgotPassword.tsx#L41)
