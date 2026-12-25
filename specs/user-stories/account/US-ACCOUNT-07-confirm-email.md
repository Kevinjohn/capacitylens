# US-ACCOUNT-07 — Confirm my email address

As a signed-in person with an unconfirmed address, I want to confirm my email so that I can continue toward company access.

**Status:** Current
**Access:** Signed-in person can request a link at the email-confirmation gate. The inspection and completion API is public with the bearer. The browser link is available while signed out, through the email-confirmation gate and when the app router is open. Another limited gate or first-company setup takes precedence.
**Entry:** Confirm your email address → Email me a confirmation link; emailed link, including the one sent by [open sign-up](US-ACCOUNT-10-open-sign-up.md)
**Documentation:** [Sign-in and access](../../docs/sign-in/index.md)
**Source:** [AccessScreens.tsx](../../../apps/frontend/src/auth/AccessScreens.tsx); [VerifyEmail.tsx](../../../apps/frontend/src/auth/VerifyEmail.tsx); [en.json](../../../packages/i18n/messages/en.json)

## Acceptance criteria

- **Email me a confirmation link** requests delivery. **Check your inbox for the confirmation link.** can also refer to a recently issued link. The screen asks the person to contact the administrator if mail is unconfigured or sending fails after link creation. Other request errors display their own messages.

| Field             | Control        | Required/default/conditions                              |
| ----------------- | -------------- | -------------------------------------------------------- |
| Choose a password | Password input | Required and initially blank; 8–128 Unicode code points. |

- If an unexpired invitation was already waiting for this address, confirmation consumes it and applies the same admission and scoped membership effects as invitation acceptance.
- The page asks the person to confirm their address and choose a password to finish setting up the account; after open sign-up this is the first password they choose. **Confirm address** submits the password after the non-consuming link check. An invalid password keeps the form open. Confirmation changes the credentials and asks the person to sign in with the chosen password. It also ends every existing session for the account. **Try again** rechecks an unavailable link status. Invalid or expired links point the person to **Forgot password?** on the sign-in screen, since a password reset also confirms the address. An uncertain completion clears the draft and asks the person to try the chosen password, then the previous password if needed.

## User flow

```mermaid
flowchart TD
  gate["Confirm your email address"] --> send["Email me a confirmation link"]
  send -->|Accepted| inbox["Check inbox and open the link, including while signed out"]
  send -->|Mail unavailable or request fails| error["Read the request error"]
  inbox -->|Valid| password["Enter Choose a password and select Confirm address"]
  password -->|Password invalid| password
  password -->|Confirmed| success["Go to sign in with the chosen password"]
  password -->|Outcome unclear| unknown["Draft clears; try signing in with the chosen password, then the previous one"]
  inbox -->|Invalid or expired| invalid["Use Forgot password? on the sign-in screen"]
  password -->|Invalid or expired| invalid
  inbox -->|Could not check| retry["Try again"]
  retry --> inbox
```
