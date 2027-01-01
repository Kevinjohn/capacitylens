---
title: Ongoing administration
description: Keep access, working patterns and company closures up to date as your team and work change.
prev: false
next: false
---

<span id="regular-tasks"></span>
<span id="what-s-next"></span>

Keep access, working patterns and closures up to date as people and work change.

## Do a weekly check

- On **Schedule**, look for red utilisation percentages: those people are over capacity within
  the next 14 days. [Spot overwork](/using/read-the-schedule#reading-overwork)
- Set tentative bookings to **Confirmed** once the work is won, or delete them if it is lost.
  Until then they count towards utilisation and over capacity.
  [Book work you might not win](/using/schedule-work#book-work-you-might-not-win)
- On **Time off**, check upcoming time off and company closures, and add any that are missing.

## Change access

![Change member role dialog explaining Editor permissions before saving](../screenshots/flows/admin_change_member_role.jpg)

Open **Team & access**. Review **Invitations** and revoke any that are no longer needed.
Use the edit icon to change a member's role and the link icon to change their schedule row.

![Team & access: Member actions dialog](../screenshots/flows/admin_member_actions.jpg)

**More actions** holds **Suspend**, or **Restore membership** for a suspended member.
[Stop access](/admin/invite-teammates#stop-access) explains both.

## Change working patterns

1. Open **Resources** and edit the person.
2. Update **Working days**, or **Start date** and **End date**.
3. Select **Save**.

A person's working days, together with the company's, set their capacity. Changing them
recalculates utilisation and conflicts; it does not move bookings. Availability dates are inclusive.
Outside them capacity is zero, but existing bookings stay visible. Check
[Set availability dates](/using/resources#set-availability-dates) before narrowing someone's
availability.

Archive a person when they leave active scheduling. Open **Archived** on **Resources** to find them.

## Add a company closure

![Time off: Company closures with Add closure form](../screenshots/flows/admin_ongoing_administration_2.png)

1. Open **Time off**.
2. Under **Company closures**, select **Add closure**.
3. Enter the name and the **Start** and **End** dates (inclusive), and select **Save**.

A closure sets capacity to zero for every person and placeholder on those dates, including people
added later. It does not cover external parties or remove bookings; overlapping work shows as a
conflict. Shortening or deleting the closure restores capacity without moving bookings.

For one person away, [record time off](/using/time-off#record-time-off).

<span id="ask-the-owner-or-operator"></span>

## Ask the Owner or installer

<span id="owner-and-operator-handoffs"></span>

Ask the Owner to transfer ownership, anonymise the company or replace its schedule with
**Import JSON**. You can add people, clients and projects yourself with
[Import CSV / Excel](/using/settings#import-and-export). Ask the installer about backups, upgrades and sign-in setup. When something goes wrong, copy a report
from [Diagnostics](/admin/diagnostics), linked from **Help**.

Next: [Admin FAQ](/admin/faq) — common access problems.
