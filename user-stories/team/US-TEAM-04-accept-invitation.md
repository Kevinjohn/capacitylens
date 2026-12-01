# US-TEAM-04 — Check my invitation link

As an invited person, I want to check the invitation before accepting it so that I know which address I will use to create my account.

**Status:** Current
**Access:** Person who has an invitation link. Preview requires the link's valid bearer.
**Entry:** Open the invitation link
**Documentation:** [Accept an invitation](../../docs-src/using/join-your-team.md#accept-an-invitation)
**Source:** [InviteAccept.tsx](../../apps/frontend/src/components/invitations/InviteAccept.tsx); [invitation_links_controller.ts](../../apps/backend/app/controllers/invitation_links_controller.ts)

## Acceptance criteria

- A person who is already signed in sees **Sign out to accept this invitation** with their email, **Sign out** and **Go to CapacityLens** instead of the preview, whatever access step would otherwise apply. **Sign out** ends the session and reloads the same invitation link, which then opens signed out. A link the server refuses (already used or expired) shows **This invitation can't be used** and only **Go to CapacityLens**.
- The browser removes the invitation fragment from the address bar before preview. Reloading the page requires opening the original link again. Opening a different invitation replaces the preview and clears any draft on the page.
- A valid link shows its fixed email and **Invitation role**. Where a company exists, the **Company** row shows the installation's company and the role comes from the invitation. Before setup the role text is **Company setup** and the company row is absent.
- The preview leaves the link usable. Its company information describes the installation and does not determine whether the invitation acceptance creates a membership. [Create my account from an invitation](../account/US-ACCOUNT-06-sign-up.md) owns the form, acceptance and next steps.
- An invalid or expired link shows an error and **Go to App**. If the preview cannot be read, the page reports the unavailable status or network error, asks the person to reopen the original link, and offers the same exit.

## User flow

```mermaid
flowchart TD
  open["Open invitation link"] --> check{"Can it be checked?"}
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
  page["Read and remove the invitation fragment"] --> endpoint["POST preview with the bearer in the body; validate and call Account Kit inspect"]
  endpoint -->|Valid| company["Read the installation company and serialize email, company and role context"]
  company --> form["InviteAccept renders the form and preview"]
  endpoint -->|HTTP 400, 404 or 422| invalid["Render invalid invitation"]
  endpoint -->|Other refusal or bad response| unavailable["Render preview unavailable"]
  page -->|Transport failed| network["Render network error"]
  invalid --> app["Offer Go to App"]
  unavailable --> app
  network --> app
```

The form continues in [Create my account from an invitation](../account/US-ACCOUNT-06-sign-up.md#code-flow).

**Code references:** [InviteAccept.tsx](../../apps/frontend/src/components/invitations/InviteAccept.tsx#L55) · [Preview and form](../../apps/frontend/src/components/invitations/InviteAccept.tsx#L148) · [invitationSignUpApi.ts](../../apps/frontend/src/account/invitationSignUpApi.ts#L47) · [invitation_links_controller.ts](../../apps/backend/app/controllers/invitation_links_controller.ts#L17) · [admission.ts](../../apps/backend/start/routes/admission.ts#L27) · [invitations.spec.ts](../../apps/backend/tests/functional/auth/invitations.spec.ts#L182)
