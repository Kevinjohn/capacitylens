# US-ACCOUNT-07 — Confirm my email address

As a signed-in person with an unconfirmed address, I want to confirm my email so that I can continue toward company access.

**Status:** Current
**Access:** Signed-in person can request a link at the email-confirmation gate. The inspection and completion API is public with the bearer. The browser link is available while signed out, through the email-confirmation gate and when the app router is open. Another limited gate or first-company setup takes precedence.
**Entry:** Confirm your email address → Email me a confirmation link; emailed link, including the one sent by [open sign-up](US-ACCOUNT-10-open-sign-up.md)
**Documentation:** [Sign-in and access](../../docs/sign-in/index.md)
**Source:** [AccessScreens.tsx](../../../apps/frontend/src/auth/AccessScreens.tsx); [VerifyEmail.tsx](../../../apps/frontend/src/auth/VerifyEmail.tsx); [en.json](../../../apps/frontend/messages/en.json)

## Acceptance criteria

- **Email me a confirmation link** requests delivery. **Check your inbox for the confirmation link.** can also refer to a recently issued link. The screen asks the person to contact the administrator if mail is unconfigured or sending fails after link creation. Other request errors display their own messages.

| Field             | Control        | Required/default/conditions                              |
| ----------------- | -------------- | -------------------------------------------------------- |
| Choose a password | Password input | Required and initially blank; 8–128 Unicode code points. |

- If an unexpired invitation was already waiting for this address, confirmation consumes it and applies the same admission and scoped membership effects as invitation acceptance.
- The page asks the person to confirm their address and choose a password to finish setting up the account; after open sign-up this is the first password they choose. **Confirm address** submits the password after the non-consuming link check. An invalid password keeps the form open. Confirmation changes the credentials and asks the person to sign in with the chosen password. **Try again** rechecks an unavailable link status. Invalid or expired links point the person to **Forgot password?** on the sign-in screen, since a password reset also confirms the address. An uncertain completion clears the draft and asks the person to try the chosen password, then the previous password if needed.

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

## Code flow

```mermaid
flowchart TD
  gate["AuthProvider renders AccessScreen with the confirmation gate"] --> send["authApi.sendEmailVerification calls POST /api/v1/auth/email-verification/requests"]
  send --> check["EmailVerificationRequestsController.store checks mail setup and reads the signed-in account through auth.use(web).getUserOrFail()"]
  check -->|Mail configured and signed-in account available| kitMail["Account Kit issues and sends a verification link when needed"]
  check -->|Mail unavailable| admin["Show contact-admin message"]
  check -->|Session refused| sendError
  kitMail -->|Accepted, including recent issue or already verified| sent["Show inbox acknowledgement"]
  kitMail -->|Committed delivery failure| admin
  send -->|Other error| sendError["Show request error"]
  link["VerifyEmail opens the bearer URL when AuthProvider permits that route"] --> inspect["authApi.inspectEmailVerification calls POST /api/v1/auth/email-verification/preview for non-consuming inspection"]
  inspect -->|Unavailable| retry["Try again reruns inspection"]
  retry --> inspect
  inspect -->|Invalid or expired| invalid["Show invalid link"]
  inspect -->|Valid| form["Show password form"]
  form -->|Invalid password| form
  form -->|Valid submit| complete["authApi.completeEmailVerification calls PUT /api/v1/auth/email-verification"]
  complete --> kit["EmailVerificationsController calls AccountRequestService; Account Kit spends the proof, sets the password, claims live invitations for the address and revokes existing sessions in the transaction"]
  kit -->|Success or E_VERIFICATION_COMMITTED| done["Clear password and show completion with sign-in"]
  kit -->|E_INVALID_TOKEN| invalid
  kit -->|Ordinary refusal| form
  kit -->|Other 5xx| uncertain["Clear the password and explain which passwords to try before requesting a fresh link"]
  complete -->|No response| uncertain
```

See [Signed-in requests](../REFERENCE.md#signed-in-requests) for the raw guard and account check used to send the link.

**Code references:** [AuthProvider route precedence](../../../apps/frontend/src/auth/AuthProvider.tsx#L372) · [Email-confirmation gate](../../../apps/frontend/src/auth/AccessScreens.tsx#L115) · [VerifyEmail route token](../../../apps/frontend/src/auth/VerifyEmail.tsx#L26) · [VerifyEmail completion](../../../apps/frontend/src/auth/VerifyEmail.tsx#L71) · [Email confirmation preview and update routes](../../../apps/backend/start/routes/auth.ts#L25) · [email_verification_requests_controller.ts](../../../apps/backend/app/controllers/email_verification_requests_controller.ts#L16) · [email_verifications_controller.ts](../../../apps/backend/app/controllers/email_verifications_controller.ts#L14) · [AccountRequestService.completeEmailVerification](../../../apps/backend/app/services/account_kit/account_request_service.ts#L79) · [Invitation effects callback](../../../apps/backend/providers/package_callbacks_provider.ts#L84) · [admission.spec.ts](../../../apps/backend/tests/functional/auth/admission.spec.ts#L659)
