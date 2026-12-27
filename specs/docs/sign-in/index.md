---
title: Sign-in and access
description: Sign in with a password, accept an invitation, ask for approval and join your company.
---

Everyone signs in with an email address and password. The disposable demo prints its development sign-in in the terminal. Every server requires a signed-in,
approved company member. CapacityLens has no
Google, Microsoft or other company sign-in.

## Join through an invitation

An Owner or Admin invites you from **Team & access**, and CapacityLens emails you the link. The link
works once and expires after seven days. For an expired link, an Owner or Admin creates a new
invitation for the still-unregistered address. If you already accepted the link, sign in with the account you created and check your access.

1. Open the link. The page shows the company and the role you were invited with.
2. Enter your **Name** and choose a **Password**, then select **Accept invitation**. Your address is
   the one the invitation was sent to.
3. The company opens with the role on your invitation. An invitation from an Owner or Admin is
   their approval, so there is no separate request. Nobody joins as Owner.

An invitation creates a new sign-in. If you already have an account, or signed up without an
invitation, select **Ask for access**. An Owner or Admin approves new people in **Team & access**
under **Waiting for approval**; select **Check again** once they tell you it's done, and the company
opens. If nobody can approve you, the installer can with `admission:approve`; then select **Join
company** when offered. **Join company** works only while the installation has one company. With more
than one, wait for an Owner or Admin to approve you: the installer's approval cannot add you to a
company.

An invitation does not put you on the schedule. An Owner or Admin links your membership to a
scheduled person after you join.

## Create an account

Some installations let you create an account without an invitation. The sign-in page then shows
**Need an account? Create one**.

1. Select **Create one**, enter your **Name** and **Email**, then select **Create account**. No
   password is needed yet.
2. Open the link in the confirmation email, choose a password and select **Confirm address**.
3. Sign in with that password, select **Ask for access** and wait for an Owner or Admin to approve
   you.

If the address already has an account, or sign-up is closed, the form says so. If the confirmation
email could not be sent, or its link has expired, select **Forgot password?** on the sign-in page: a
password reset also confirms your address.

## When you see a limited screen

Before the app opens, the sign-in checks show the first step that applies.

- **Confirm your email address.** Select **Email me a confirmation link**, then open the link and
  choose your password.
- **Waiting for access.** If **Ask for access** is offered, select it and wait for an Owner or Admin.
  Select **Check again** after their decision. The same heading appears with a refusal message if
  your address is outside an allowed domain, you lack invitation evidence, or an Owner or Admin
  declined your request or paused your access. Follow the message or ask an Owner or Admin about their decision.
- **Join the company.** You are approved but not yet a member, for example after the installer
  approved you or recorded an invitation for an existing sign-in. Select **Join company** to join with the invited role, or
  as a Viewer when none was recorded. If the installation has more than one company, joining is
  refused; ask the installer to withdraw that approval, then ask an Owner or Admin to approve you.

Approval, refusal and withdrawal take effect on your next request. A suspended membership is
retained. If you are still admitted, a company page can show **No company access** with your email
and **Ask an admin for an invite to join an existing company.** Ask an Owner or Admin to restore
your membership, then select **Check again**, or select **Sign out** to use another account.

## Passwords and sessions

<span id="sessions-and-staying-signed-in"></span>

You stay signed in until fourteen days pass without activity, until ninety days after you signed
in, or until you sign out. Changing your password in **Account**, or resetting it, signs you out
everywhere, including the browser you used. Sign in again with the new password.

A password needs 8 to 128 characters. CapacityLens refuses a commonly used password, and one that
contains your email address or the product name.

Select **Forgot password?** when it appears on the sign-in page. Check the email address, then choose
**Email reset link**. **Back to sign in** returns you to the password form. If recovery is unavailable or
the email does not arrive, contact the installer. The installer’s
[stopped-server recovery command](/self-hosting/backups-and-restore#recover-a-sole-owners-local-password)
applies to an eligible sole Owner.

Transferring ownership, replacing company data with **Import JSON** and anonymising every person in
the company ask for your password again for each action. Other administration needs only the right role.

Address confirmation and password resets need the server's email delivery; without it, CapacityLens
says so instead of sending. Invitations are emailed when mail is configured, or shown once to the
Owner or Admin as a single-use link to copy and share privately when mail is not configured.

## When someone leaves

In **Team & access**, select **Suspend**. They lose company access on their next request and cannot
rejoin until an Owner or Admin selects **Restore membership** under **Suspended members**.
