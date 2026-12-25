# US-TEAM-04 — Check my invitation link

As an invited person, I want to check the invitation before accepting it so that I know which address I will use to create my account.

**Status:** Current
**Access:** Person who has an invitation link. Preview requires the link's valid bearer.
**Entry:** Open the invitation link
**Documentation:** [Accept an invitation](../../docs/using/join-your-team.md#accept-an-invitation)
**Source:** [InviteAccept.tsx](../../../apps/frontend/src/components/invitations/InviteAccept.tsx); [invitation_links_controller.ts](../../../apps/backend/app/controllers/invitation_links_controller.ts)

## Acceptance criteria

- A person who is already signed in sees **Sign out to accept this invitation** with their email, **Sign out** and **Go to CapacityLens** instead of the preview, whatever access step would otherwise apply. **Sign out** ends the session and reloads the active invitation link, which then opens signed out. A newer invitation opened before sign-out completes replaces it; a tokenless replacement leaves no bearer to restore and opens the unusable-link state. While the check is pending, the page shows its checking status and **Go to CapacityLens**. A missing, used or expired link shows **This invitation can't be used** with only **Go to CapacityLens**. If the check is unavailable, **Sign out** is still offered.
- The browser removes the invitation fragment from the address bar before preview and retains the token only in memory while the invitation route stays open. Reloading or leaving the route requires opening the original link again. Opening another invitation link in the same tab replaces the active invitation on both the signed-in screen and the signed-out form, clearing any draft and carrying the newest link across sign-out or a session ended elsewhere.
- A valid link shows its fixed email and **Invitation role**. Where a company exists, the **Company** row shows the company that sent the invitation and the role comes from the invitation. Before setup the role text is **Company setup** and the company row is absent.
- The preview leaves the link usable. Its company information describes the inviting company and does not determine whether the invitation acceptance creates a membership. [Create my account from an invitation](../account/US-ACCOUNT-06-sign-up.md) owns the form, acceptance and next steps.
- An invalid or expired link shows an error and **Go to App**. If the preview cannot be read, the page reports the unavailable status or network error, asks the person to reopen the original link, and offers the same exit.

## User flow

```mermaid
flowchart TD
  open["Open invitation link"] --> identity{"Already signed in?"}
  identity -->|Yes| gate["Wait for the invitation check"]
  gate -->|Usable or check unavailable| signed["Read Sign out to accept this invitation"]
  gate -->|Missing or invalid| spent["Read This invitation can't be used"]
  spent --> appSigned["Go to CapacityLens"]
  gate -->|Leave while checking| appSigned
  signed -->|Sign out succeeds| current{"Which invitation is active?"}
  current -->|Latest link contains a token| check
  current -->|Tokenless replacement| invalid
  signed -->|Session ends elsewhere| current
  signed -->|Open another invitation| open
  signed -->|Sign out fails| retry["Read inline error and retry"]
  retry --> signed
  signed -->|Go to CapacityLens| appSigned
  identity -->|No| check{"Can it be checked?"}
  check -->|Open another invitation| open
  check -->|Valid| details["Review email and role, and Company when shown"]
  details --> form["Continue to the Name and Password form"]
  check -->|Invalid or expired| invalid["Read the link error and ask for a new invitation"]
  check -->|Unavailable| unavailable["Read the availability error"]
  invalid --> app["Go to App"]
  unavailable --> app
```
