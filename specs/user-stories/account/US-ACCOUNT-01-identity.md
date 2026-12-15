# US-ACCOUNT-01 — Check my signed-in identity

As a signed-in person, I want to check which account I am using so that I can recognise my own sign-in.

**Status:** Current
**Access:** Signed-in person who can open the app after the account and setup gates, including with no active company when the company directory is unambiguous.
**Entry:** Account
**Documentation:** [Account](../../docs/using/account.md)
**Source:** [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx)

## Acceptance criteria

- **Your identity** shows the real signed-in person's avatar, name, email and **Edit name** action. Hover or focus a shortened email to read it in full. On narrow screens the action can stack below the identity.
- The sidebar footer opens **Account** with a person icon and a **Signed in as {who}** hover hint; the Account page itself shows the signed-in person's avatar.
- **View as member** changes the company view. Account still shows the signed-in person's identity and renders **Edit name**, **Change password**, **Delete account** and **Sign out**. The server refuses display-name updates, password changes and deletions while viewing as someone else.
- The email confirmation, admission and join screens display the email if available and offer **Sign out**. **Set up your company** offers **Sign out** without displaying the email.

## User flow

```mermaid
flowchart TD
  gate{"Can I open the app?"} -->|Email confirmation, admission or join gate| limited["Read the access step and signed-in email if available"]
  gate -->|Company setup required| setup["See Set up your company and Sign out"]
  gate -->|Yes, with or without an active company| open["Choose Account in the sidebar footer"]
  gate -->|Company directory ambiguous| recovery["Read the installation error instead of opening Account"]
  open --> details["Review my name, email and avatar, including while viewing as someone else"]
```

## Code flow

```mermaid
flowchart TD
  start["AuthProvider publishes the accepted session check"] --> status{"Active View as member?"}
  status -->|Yes| actor["fetchBootstrapAuthStatus reads the view-as status; readActiveMasqueradeAuthStatus calls parseAuthUser(masquerade.actor) for the real signed-in user and adopts the target grant"]
  status -->|No| session["GET /api/v1/bootstrap supplies the verified session user and any access or setup gate"]
  actor --> context["useAuthContextValue supplies the user"]
  session --> context
  context --> gates{"AuthProvider routing"}
  gates -->|Email confirmation, admission or join gate| limited["AccessScreen can show the email and Sign out"]
  gates -->|Setup required| setup["CompanySetup shows Sign out"]
  gates -->|Router open| shell["AppShell allows Account without an active company"]
  shell -->|Directory ambiguous| recover["AppEntryGate shows CompanyAccessRecovery"]
  shell -->|Directory unambiguous| sidebar["AppSidebar SessionMenuItem renders Account with UserRoundIcon and a Signed in as title"]
  sidebar --> account["AccountView renders the user's identity and actions"]
```

See [Retry session verification](US-ACCOUNT-08-session-verification.md#code-flow) for how the session result is obtained and [Wait for the requested page](../navigation/US-NAV-03-loading-gate.md#code-flow) for directory recovery.

**Code references:** [readActiveMasqueradeAuthStatus and parseAuthUser](../../../apps/frontend/src/auth/fetchAuthStatus.ts#L34) · [fetchBootstrapAuthStatus](../../../apps/frontend/src/auth/fetchAuthStatus.ts#L105) · [Bootstrap route](../../../apps/backend/start/routes/bootstrap.ts#L8) · [BootstrapService](../../../apps/backend/app/services/auth/bootstrap_service.ts) · [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L285) · [AppShell.tsx](../../../apps/frontend/src/components/AppShell.tsx#L221) · [AppEntryGate.tsx](../../../apps/frontend/src/components/AppEntryGate.tsx#L24) · [AppSidebar SessionMenuItem](../../../apps/frontend/src/components/AppSidebar.tsx#L210) · [ACCOUNT_LINK](../../../apps/frontend/src/lib/navLinks.ts#L72) · [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx#L47) · [AccessScreens.tsx](../../../apps/frontend/src/auth/AccessScreens.tsx#L25) · [CompanySetup.tsx](../../../apps/frontend/src/auth/CompanySetup.tsx#L136)
