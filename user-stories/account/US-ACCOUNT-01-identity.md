# US-ACCOUNT-01 — Check my signed-in identity

As a signed-in person, I want to check which account I am using so that I can recognise my own sign-in.

**Status:** Current
**Access:** Signed-in person who can open the app after the account and setup gates, including with no active company.
**Entry:** Account
**Documentation:** [Account](../../docs-src/using/account.md)
**Source:** [AccountView.tsx](../../apps/frontend/src/components/account/AccountView.tsx)

## Acceptance criteria

- Account shows the real signed-in person's avatar, name and email. Hover or focus a shortened email to read it in full. On narrow screens the row can scroll sideways.
- **View as member** changes the company view. Account still shows the signed-in person's identity and renders **Change password**, **Delete account** and **Sign out**. The server refuses password changes and deletions while viewing as someone else.
- Email, admission and membership gates display the available email and **Sign out** on Account access. **Set up your company** offers **Sign out** without displaying the email.

## User flow

```mermaid
flowchart TD
  gate{"Can I open the app?"} -->|Account access gate| limited["Read the access step and signed-in email if available"]
  gate -->|Company setup required| setup["See Set up your company and Sign out"]
  gate -->|Yes, with or without an active company| open["Open Account"]
  open --> details["Review my name, email and avatar, including while viewing as someone else"]
```

## Code flow

```mermaid
flowchart TD
  start["AuthProvider publishes the accepted session check"] --> status{"Active View as member?"}
  status -->|Yes| actor["fetchAuthStatus uses the real actor as user and adopts the read-only target grant"]
  status -->|No| session["readAuthResponse supplies the verified session user and any access or setup gate"]
  actor --> context["useAuthContextValue supplies the user"]
  session --> context
  context --> gates{"AuthProvider routing"}
  gates -->|Email, admission or membership gate| limited["AccessScreen can show the email and Sign out"]
  gates -->|Setup required| setup["CompanySetup shows Sign out"]
  gates -->|Router open| account["AppShell allows Account without an active company; AccountView renders the user's identity and actions"]
```

See [Retry session verification](US-ACCOUNT-08-session-verification.md#code-flow) for how the session result is obtained.

**Code references:** [fetchAuthStatus.ts](../../apps/frontend/src/auth/fetchAuthStatus.ts#L30) · [AuthProvider.tsx](../../apps/frontend/src/auth/AuthProvider.tsx#L284) · [AppShell.tsx](../../apps/frontend/src/components/AppShell.tsx#L213) · [AccountView.tsx](../../apps/frontend/src/components/account/AccountView.tsx#L72) · [AccessScreens.tsx](../../apps/frontend/src/auth/AccessScreens.tsx#L25) · [CompanySetup.tsx](../../apps/frontend/src/auth/CompanySetup.tsx#L131)
