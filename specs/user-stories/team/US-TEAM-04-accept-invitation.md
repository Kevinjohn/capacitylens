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
- A valid link shows its fixed email and **Invitation role**. Where a company exists, the **Company** row shows the installation's company and the role comes from the invitation. Before setup the role text is **Company setup** and the company row is absent.
- The preview leaves the link usable. Its company information describes the installation and does not determine whether the invitation acceptance creates a membership. [Create my account from an invitation](../account/US-ACCOUNT-06-sign-up.md) owns the form, acceptance and next steps.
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

## Code flow

```mermaid
flowchart TD
  route["/invitation route loads; router module takes #token before router location capture"] --> auth{"AuthProvider session check"}
  auth -->|Checking or retrying| pending["usePendingInvitationFragment strips replacement fragments and retains the active token in memory"]
  pending --> auth
  auth -->|Accepted signed-in session| gate["SignedInInvitationGate reads the active token through useInvitationLink"]
  gate -->|Token present| endpoint["readInvitationPreview sends POST /api/v1/invitations/preview; InvitationLinksController calls Account Kit inspect"]
  gate -->|Missing token| spent["Show unavailable invitation and Go to CapacityLens"]
  gate -->|Go to CapacityLens| root["Open the app root"]
  spent --> root
  auth -->|Signed out| formStart["InvitationRoute mounts InviteAccept; useInvitationLink drains the pending token"]
  formStart -->|Replacement fragment| replace["takeInvitationLink strips it; useInvitationLink remounts the form and clears its draft"]
  replace --> formStart
  formStart -->|Missing token| invalid
  formStart -->|Token present| endpoint
  endpoint -->|Valid, signed out| form["Render email, installation company and role context with the acceptance form"]
  endpoint -->|Valid or unavailable, signed in| signOut["Offer Sign out and Go to CapacityLens"]
  endpoint -->|Invalid, signed in| spent
  gate -->|Replacement fragment| replaceGate["useInvitationLink strips it and remounts the signed-in card"]
  replaceGate --> gate
  signOut -->|Confirmed| active{"SignedInInvitationCard reload callback rereads the active token"}
  active -->|Token present| restore["Restore its fragment and reload"]
  active -->|Tokenless replacement| bare["Reload the bare invitation URL"]
  restore --> route
  bare --> route
  signOut -->|Failed| inline["SignOutButton displays the error and allows retry"]
  auth -->|Session ends elsewhere| signedOut["AuthProvider clears scoped data; SignInGate renders the still-active invitation route signed out"]
  signedOut --> formStart
  endpoint -->|Invalid, signed out| invalid["Render invalid invitation"]
  endpoint -->|Unavailable, signed out| unavailable["Render preview unavailable"]
  endpoint -->|Network failure, signed out| network["Render network error"]
  invalid --> app["Offer Go to App"]
  unavailable --> app
  network --> app
```

The preview treats HTTP 400, 404 or 422 as invalid. Other refusals and unusable responses are
unavailable. A failed request follows the network outcome. The form continues in [Create my account from an invitation](../account/US-ACCOUNT-06-sign-up.md#code-flow).

**Code references:** [InvitationRoute and initial fragment take](../../../apps/frontend/src/router.tsx#L148) · [AuthProvider session and fragment gates](../../../apps/frontend/src/auth/AuthProvider.tsx#L328) · [SignedInInvitationGate](../../../apps/frontend/src/auth/SignedInInvitationGate.tsx#L49) · [usePendingInvitationFragment and useInvitationLink](../../../apps/frontend/src/auth/useInvitationLink.ts#L13) · [take, read, restore and clear token](../../../apps/frontend/src/auth/authEntryRoute.ts#L32) · [InviteAccept.tsx](../../../apps/frontend/src/components/invitations/InviteAccept.tsx#L55) · [Preview and form](../../../apps/frontend/src/components/invitations/InviteAccept.tsx#L148) · [invitationSignUpApi.ts](../../../apps/frontend/src/account/invitationSignUpApi.ts#L47) · [invitation_links_controller.ts](../../../apps/backend/app/controllers/invitation_links_controller.ts#L17) · [Invitation preview route](../../../apps/backend/start/routes/admission.ts#L27) · [Signed-in replacement and session-ending coverage](../../../apps/frontend/src/auth/AuthProvider.signedInInvitation.test.tsx#L1) · [invitations.spec.ts](../../../apps/backend/tests/functional/auth/invitations.spec.ts#L182)
