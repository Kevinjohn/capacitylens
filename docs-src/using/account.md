---
title: Account
description: Check your signed-in identity, change your password, delete your account and recover access.
prev: false
next: false
---

# Account

Check who you're signed in as, change your password or delete your account. Every member can
use it, including a Viewer.

![Account showing James Gordon’s identity and email, with Change password, Delete account and Sign out](../screenshots/flows/account_identity_current.jpg)

Open **Account** at the bottom of the left menu. It shows the identity you signed in with: avatar,
name, email and the actions available to you. Hover over or focus a shortened email to read it in
full. On a narrow screen, scroll the row sideways.

Check **Team & access → Your access** for your role in the company.

## Change your password

![Change password dialog with empty Current password, New password and Confirm new password fields](../screenshots/flows/account_change_password_form.jpg)

1. Select **Change password**.
2. Enter your **Current password**, a **New password** of 15–128 Unicode code points and the same value in
   **Confirm new password**.
3. Select **Change password**. When sign-in opens, use your new password.

A saved change ends every session and returns this browser to sign-in, even if a follow-up step fails.
A new password cannot be on the common-password list or contain your full email address, an email
local part of at least four Unicode characters, or the product name. This check runs offline. If the form rejects your current or new password,
correct the error and try again. **Cancel** clears the form.

If the connection fails and the result cannot be confirmed, try signing in with the new password
before submitting another change.

## Sign out

Select **Sign out** when you finish, especially on a shared device. It ends this browser's
session only; your membership and scheduling records stay.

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

Your sign-in, sessions and company memberships are removed and this browser returns to the sign-in
page even if a follow-up step fails. Existing unexpired invitations you sent remain valid. Audit
entries retain the former account ID and action details. The scheduled person’s name remains on
past schedules until an Owner or Admin anonymises the record. Deletion is permanent.

If the password is wrong, the dialog says **Incorrect password.** and nothing is deleted. After five
wrong passwords in a minute, password confirmation is blocked for 20 minutes.

If the connection fails and the outcome is unclear, try signing in before attempting deletion again.

An Owner cannot delete their account while they own a company: transfer ownership first in
**Team & access**, then delete.

## If you can't sign in

Select **Forgot password?** when it appears on the sign-in page and open the emailed link. If the
control is unavailable or the email does not arrive, ask your installer. Resetting your password
ends your existing sessions on every browser and device.

Next: [Team & access](/using/team-access) — check your role.
