---
title: Account
description: Check your identity and company permissions, edit your display name, change your password, delete your account and recover access.
prev: false
next: false
---

# Account

Check who you're signed in as, review your company permissions, edit your display name, change your password or delete your account. Every member can use it, including a Viewer.

![Account showing Your identity, Your access, Edit name and the Security actions](../screenshots/flows/using_account_1.png)

Open **Account** at the bottom of the left menu. **Your identity** shows your avatar, name and
email. Hover over or focus a shortened email to read it in full.

## Your access

**Your access** shows your company role and its summary. Select **See all permissions** to check
what you can do. **Hide all permissions** collapses the list. If you need different access, ask
your company's Owner or Admin. [Roles and permissions](/getting-started/roles-and-permissions)
compares every role.

## Security

Find **Change password**, **Sign out** and **Delete account** under **Security**.

## Edit your display name

1. In **Your identity**, select **Edit name**.
2. Enter your new **Display name** and select **Save name**.

The name must contain 1–100 Unicode code points. CapacityLens normalises Unicode and collapses repeated whitespace; it refuses empty names and unsupported characters rather than removing them. Ordinary punctuation and currency or math symbols are allowed.

Your updated name appears across company member lists and when you point at **Account** in the left menu. When email delivery is
configured, CapacityLens sends a confirmation notice to your email address.

## Change your password

![Change password dialog with empty Current password, New password and Confirm new password fields](../screenshots/flows/account_change_password_form.jpg)

1. Select **Change password**.
2. Enter your **Current password**, a **New password** of 8–128 Unicode code points and the same value in
   **Confirm new password**.
3. Select **Change password**. The dialog confirms the change; select **Go to sign in** and use
   your new password.

A saved change ends every session. The dialog says the password changed, or that it changed but
some follow-up cleanup failed; either way the new password is active. Selecting **Go to sign in**
or closing the dialog returns this browser to sign-in. If you close the dialog before the change
finishes, the browser returns to sign-in as soon as it does.
A new password cannot be on the common-password list or contain your full email address, an email
local part of at least four Unicode characters, or the product name. This check runs offline. If the form rejects your current or new password,
correct the error and try again. **Cancel** clears the form.

If the connection fails and the result cannot be confirmed, try signing in with the new password
before submitting another change.

## Sign out

Select **Sign out** when you finish, especially on a shared device. It ends this browser's
session only; your membership and scheduling records stay.

If you open an invitation while signed in, select **Sign out** on the invitation page to continue.
CapacityLens reopens the active invitation in this tab while signed out. If another invitation link
replaces it before sign-out completes, the newer link takes its place. A tokenless replacement, a
page reload or leaving the page clears the active link; reopen the invitation from the email.

Account doesn't list your other sessions. Changing your password signs out every browser and
device. An Owner or Admin can also [sign a member out everywhere](/admin/invite-teammates#stop-access)
from Team & access. Sessions end after 14 days without use or 90 days after sign-in, even with
continuous use.

To leave a company, ask its Owner or Admin to suspend your membership. Only an Owner or Admin can
restore it, with the same role.

## Delete your account

1. Select **Delete account**.
2. Enter your **Current password** and select **Delete account**. The password confirms this one
   deletion, as it does for other sensitive actions.

Your sign-in, sessions and company memberships are removed, even if a follow-up step fails. The
dialog says **Your account has been deleted.**; select **Go to sign in** or close it to return to
the sign-in page. Existing unexpired invitations you sent remain valid. Audit
entries retain the former account ID and action details. The scheduled person’s name remains on
past schedules until an Owner or Admin anonymises the record. Deletion is permanent.

If the password is wrong, the dialog says **Incorrect password.** and nothing is deleted. After five
wrong passwords in a minute, password confirmation is blocked for 20 minutes.

If the connection fails and the outcome is unclear, try signing in before attempting deletion again.

An Owner cannot delete their account while they own a company. For an Owner, **Delete account** asks
for no password: it says to transfer ownership first and offers **Go to Team & access**. Open the
**Transfer ownership** tab and complete the transfer before deleting your account.

## If you can't sign in

Select **Forgot password?** when it appears on the sign-in page. The recovery form replaces the
sign-in form, carries over and focuses the email address, and offers **Back to sign in**. Submit
**Email reset link**; the confirmation does not reveal whether the address has an account. If the
control is unavailable or the email does not arrive, ask your installer. Resetting your password
ends your existing sessions on every browser and device. If the reset confirms a previously
unconfirmed address, CapacityLens also applies its admission and membership rules to any waiting
unexpired invitation. Follow any company access step shown after signing in.

The reset page checks the link before showing the password fields. A used or expired link says so
and offers **Go to sign in**, where you can request a new one. If the page cannot check the link
right now, select **Try again**.

Next: [Team & access](/using/team-access) — manage company members and access requests.
