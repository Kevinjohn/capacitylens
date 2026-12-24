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
