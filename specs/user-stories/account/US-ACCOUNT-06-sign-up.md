# US-ACCOUNT-06 — Create my account from an invitation

As an invited person, I want to create my sign-in from an invitation so that I can sign in and continue to the applicable access step.

**Status:** Current
**Access:** Person with a valid invitation for an address that does not already have an account.
**Entry:** [Invitation preview](../team/US-TEAM-04-accept-invitation.md) → Accept invitation
**Documentation:** [Accept an invitation](../../docs/using/join-your-team.md#accept-an-invitation)
**Source:** [InviteAccept.tsx](../../../apps/frontend/src/components/invitations/InviteAccept.tsx); [invitation_acceptances_controller.ts](../../../apps/backend/app/controllers/invitation_acceptances_controller.ts)

## Acceptance criteria

| Field    | Control        | Required/default/conditions                                                                                                                                                                                                                                                                        |
| -------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name     | Text input     | Required, initially blank with initial focus. Up to 100 Unicode code points after NFC and whitespace normalization (collapse runs and trim); empty values and disallowed characters are rejected rather than repaired or truncated. Ordinary punctuation and currency/math symbols remain allowed. |
| Password | Password input | Required and initially blank. 8–128 Unicode code points.                                                                                                                                                                                                                                           |

- **Accept invitation** uses the fixed email from the invitation and is disabled during submission. An existing account keeps the form open with a message to sign in. A password that is too common, or contains the full invited email address, an email local part of at least four Unicode characters or the product name, keeps the form open with the server's reason. Invalid or expired link and an unconfirmed submission each offer **Go to App**.
- The browser sends the canonical name. The server applies the same name rule; invalid input keeps the form open with an error.
- Acceptance confirms the email and records invitation evidence. A company invitation creates the scoped membership with the invited role in the acceptance transaction. It also records approval if the inviting Owner or Admin still has authority and meets the admission rules. A missing or no-longer-eligible inviter leaves the new member to [request admission](../team/US-TEAM-05-request-admission.md). Even with approval, an address subject to a domain refusal cannot enter the company.
- The server can consume multiple live invitations for the same address during acceptance. Membership effects follow each invitation’s stored scope. An invitation without a company creates no membership. On an empty installation, the eligible bootstrap identity continues to [company setup](../navigation/US-NAV-14-company-picker-setup.md), which grants Owner. If a company already exists, an unscoped operator invitation can display that company in the preview. For access the person still needs admission and [Join company](US-ACCOUNT-09-limited-access.md) if they have no membership.
- An accepted response continues to the app's session check. If acceptance succeeded but sign-in did not, sign in with the new password.

## User flow

```mermaid
flowchart TD
  preview["Review the invitation"] --> form["Enter Name and Password and select Accept invitation"]
  form -->|Ordinary refusal or invalid fields| correction["Read the form message"]
  form -->|Email already registered| existing["Form stays open with a message to sign in"]
  form -->|Invalid or expired link| invalid["Ask for a new link or Go to App"]
  form -->|Result unclear| uncertain["Go to App and check whether the new sign-in works"]
  form -->|Accepted| session["Continue to the app and sign in if prompted"]
  session -->|Company invitation| access["Follow the admission steps"]
  session -->|Bootstrap before company setup| setup["Set up your company when eligible"]
  session -->|Unscoped invitation with existing company| join["Follow admission, then Join company if offered"]
```
