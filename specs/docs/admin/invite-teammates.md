---
title: Invite teammates
description: Invite teammates by email, approve them, choose their role, link them to their schedule row, and change or stop their access later.
prev: false
next: false
---

<span id="steps"></span>
<span id="what-s-next"></span>

Invite people, choose what they can do, and later change or stop their access. Only an Owner or
Admin can do this. An Editor or Viewer who opens **Team & access** sees a note pointing to
**Account** instead of **Invite someone**.

## Send an invitation

![Invite someone dialog with Editor selected, an Email field and Create invite](../screenshots/steps/admin_invite_editor_dialog.png)

1. Open **Team & access** and select **Invite someone** in **Members** or **Invitations**.
2. Choose the **Role**. The dialog summarises the selected role. To inspect your own permissions,
   use **See all permissions** under **Your access** in **Account**.
   [Roles and permissions](/getting-started/roles-and-permissions) compares the roles.
3. Enter the teammate's email. The invitation is bound to that address; when email delivery is not
   configured, share the link privately with that teammate because manual delivery does not verify
   mailbox ownership.
4. Select **Create invite**. CapacityLens emails the link when email delivery is configured, or
   opens a dialog with a single-use link to copy and share privately when email delivery is not set
   up.

If email delivery is configured and the invitation was saved but the email failed, a warning says
so: select **Resend** on its row to try again. If the address already has a pending invitation,
nothing is created or sent and the dialog says so: use **Resend** on the existing row.

Each link works once and expires after seven days. When email delivery is configured, the link is
never shown in CapacityLens; when email delivery is not configured, the link is shown once in the
dialog and cannot be read back after closing it. **Resend** issues a fresh link (emailed or
copyable) and stops the old one working. An invitation never adds the person to the schedule:
[link their membership to a Resource](#change-a-members-role-or-schedule-row) after they join.

<span id="what-the-invitee-sees"></span>

## Check what the invitee sees

![Accept invite page showing the company, the invited role, Name, Password and Accept invitation](../screenshots/flows/join_invitation_preview.jpg)

The link shows your company name and the invited role. The invitee enters their name, chooses a
password and selects **Accept invitation**. An invitation creates a new sign-in. Creating, resending
and accepting an invitation all refuse an address that already has an account, including one that
belongs to another company on the same installation. Adding an existing account to a second company
is not available yet; invite the person at a different address. Accepting your invitation also
approves the person, so they open the schedule with the invited role straight away.
If an existing account is waiting for access, approve it under **Waiting for approval**.
[Sign-in and access](/sign-in/#join-through-an-invitation) has their steps.

## Approve new people

![Waiting for approval showing the email search, an Editor request under Asked for access and the Approve and Decline buttons](../screenshots/steps/owner_approve_admin.png)

People you invite are approved when they accept. Someone who signed up without your invitation
selects **Ask for access** and appears under **Waiting for approval** in **Team & access**. Select
**Waiting for approval** to see those requests. An invited person can also wait there, with the role they were invited as, when the person who
invited them can no longer approve them or the invitation came from your operator. Select
**Approve** to let them in, or **Decline** to refuse. Approving makes them a member with their
invited role, or Viewer, and they appear under **Members** straight away, so you can change their
role or link them to a Resource. They see the result the next time they select **Check again**.
Approval does not restore a suspended membership; use **Restore membership** instead. Nobody can reach company data before an Owner or Admin invites or approves them.

A declined person moves to **Declined**, so you can still select **Approve** if you declined by
mistake. A person whose earlier approval was withdrawn is listed under **Needs re-approval**. Each
list shows up to 25 people at a time, with **Previous** and **Next** when there are more. To find
someone, type part of their email address in the search field. In a long list, a search can show few
or no people on a page while **Next** is still available. Select **Next** to keep searching.

When the installation has more than one company, someone who signed up without an invitation appears
to every company. The first **Approve** or **Decline** applies to all of them. **Approve** adds the
person to your company only. Any company can still approve a declined person from **Declined**.
People you invited appear only to your company.

## Revoke an invitation

<span id="outstanding-invites"></span>
<span id="pending-invites"></span>

Select **Invitations** to see the list of open invitations, sorted by
role and then email address.
Its search finds invitations by email address whatever the case, and it shows 25 at a time; when
there are more, use **Previous**, the page numbers and **Next** below the list. Select **Revoke**
to cancel one or **Resend** to issue a fresh link (emailed when mail is configured, or shown once
to copy when mail is not configured). A row that expires while the list is open shows as expired
and offers neither action: create a new invitation for the unregistered address, which replaces
the expired one. Acceptance removes the row. Someone who already
accepted should sign in and [check their access](/sign-in/#when-you-see-a-limited-screen).

## Change a member's role or schedule row

<span id="managing-someone-who-already-joined"></span>

Send new members [See your work](/using/). Members are listed by role, Owner first, then by name.
Members opens on the active list. Select **Suspended** to see suspended members or **Active** to go
back. The status switch appears when suspended memberships are available. Each list has its own search, which finds people by name or email address whatever
the case, and shows 25 people at a time; when there are more, use **Previous**, the page
numbers and **Next** below the list. Each row offers the actions you may take on that member;
nobody can change the Owner or their own membership:

- The edit icon changes their role. The dialog explains the consequences before you **Save role**.
- The **link icon** opens **Link to Resource**. Choosing a person saves immediately and does not
  change their access. **Remove link to resource** unlinks them immediately.
  [Link a person to a member](/using/resources#link-a-person-to-a-member)
- **More actions** offers **Suspend**, or **Restore membership** for a suspended member.

You cannot reset another member's password from CapacityLens. A member who
is locked out can select **Forgot password?** when it appears. If the control is unavailable,
they should contact the installer.

## Stop access

Select **Suspend** in **More actions**. It signs them out on every device at once and keeps their
role and history. Select **Suspended** in **Members** to find them. In their **More actions** menu,
select **Restore membership** to bring them back with the same role. They cannot restore themselves,
and you cannot suspend yourself or the Owner.

To end a member's sessions without changing their access, select **Sign out everywhere** in
**More actions** and confirm. Every browser they are signed in on asks them to sign in again on
its next request; they keep their membership and sign in with their password. You cannot sign out
yourself or the Owner this way.

Both actions sign the person out of every company they belong to. If they also belong to a company
where you cannot manage them, both are refused and nothing changes. Ask someone who can manage them
in every one of those companies. Nobody can manage an Owner: if they own another company, its
[ownership must be transferred](/owner/responsibilities#transfer-ownership) first.

If the connection drops before the reply arrives, a warning says the sign-out could not be confirmed.
The member list does not show sessions, so it cannot tell you either. You can select **Sign out
everywhere** again, which also ends any session they have started since.

A member whose approval is not granted (still waiting, declined or withdrawn) cannot open the
company, even with an active membership. That happens, for example, when someone accepts an
invitation after the Admin who sent it lost the right to invite. Their row in **Members** shows **Blocked — needs approval**. On the row of a member you
can manage, select **Approve access** to let them in again. Nobody can approve the Owner this way:
if the Owner's approval is not granted, the installer approves them with the `admission:approve`
command. Approving does not restore a suspended membership, and
restoring does not approve: a suspended member whose approval is not granted shows both
**Suspended** and **Blocked — needs approval** and needs both **Restore membership** and **Approve
access**.

Use **Restore membership** for a suspended member. For an existing account without a membership,
follow the [existing-account steps](/sign-in/#join-through-an-invitation).

<span id="if-they-come-back-with-a-new-sign-in"></span>

A new account for the same person needs a fresh invitation, or an Owner or Admin's approval.

Each company manages its own members and invitations. Companies on the same installation share the
[requests from people who signed up without an invitation](#approve-new-people).

Next: [Admin FAQ](/admin/faq) — fix a stuck invitation.
