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
