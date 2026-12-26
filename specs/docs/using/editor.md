---
title: Plan work as an Editor
description: Check your role, prepare what a booking needs, book and change work within the scheduling rules, and recover from common interruptions.
prev: false
next: false
---

Keep the team's plan up to date: bookings, resources, time off, clients, projects, activities and
ordinary company settings. Admins and Owners manage membership and decide who can join. You can
add people, clients and projects with [Import CSV](/using/settings#import-and-export). Only the Owner
replaces the schedule with **Import JSON**, transfers ownership or anonymises all people.

![Schedule showing existing bookings, time off, utilisation and the controls for adding work](../screenshots/flows/editor_schedule_current.jpg)

[See your work](/using/) covers joining and finding your way round Schedule.

## Check your role and company

![Account showing the company role summary under Your access](../screenshots/flows/using_account_1.png)

Open **Account** near the bottom of the menu and check your role under **Your access**. If it says Viewer, ask an
Owner or Admin for Editor access. If the installation reports more than one stored company, ask
the installer to resolve it before continuing.

Signing in alone doesn't make you a member: follow [Join your team](/using/join-your-team) with
the address you were invited on. Being on the schedule doesn't give someone a sign-in, either.

## Check who has room

Before booking, read the person's row as a whole: utilisation, working days, time off and existing
bookings. Clear any filter when expected work is missing.
[Spot overwork](/using/read-the-schedule#reading-overwork) explains the percentage and why a blank
cell doesn't prove spare capacity.

If **Overview** is in your menu, use **Has availability** to compare the team week by week. Only
Owners and Admins see it by default; an Owner or Admin can open it to Editors. [Overview](/using/overview)
explains the figures.

## Prepare what the booking needs

Check **Resources** for the person and their working pattern, and add them if they're missing; an
invitation doesn't add them. When your company uses disciplines, **Disciplines** holds their groups.

Check **Clients**, **Projects** and **Activities** for the work. A project activity belongs to its
project. Choose **Internal** in the Project picker for an internal activity. For an **All
projects** activity, choose a real project or **No specific project**. Use existing records rather than making a second copy. If your company allows it, add an
activity from the booking form.

[Resources](/using/resources), [Disciplines](/using/disciplines),
[Clients and projects](/using/projects) and [Activities](/using/activities) explain the forms,
privacy and placeholders.
[Archive or restore a client or project](/using/projects#archive-or-restore-a-client-or-project)
explains what happens to their bookings.

Open **Archived** on Resources, Clients, Projects or Activities when the page has records to recover.
Editors see the identity details needed to choose a record. Owners and Admins also see resource job
titles. Select **Restore** on the archived item. Linked work returns when the related records remain
eligible.

## Book work

![Editor allocation form with dates, daily hours, status, note, working-day exception](../screenshots/flows/editor_allocation_form.jpg)

1. On **Schedule**, select **+** beside the person's name, or drag across the dates on their row.
2. Choose the project and activity, then the dates. Enter the amount in your company's units:
   Hours, Days or Blocks.
3. Mark the booking tentative or add a note if that helps. If you use **Repeat**, check the preview
   before saving.
4. Select **Save**, then check the bar sits on the right row and dates, and look at utilisation. If
   the booking puts the person over capacity or overlaps time off, a notice says so after saving.

Tracked bookings follow the effective working week and the person's availability dates. A new
booking must start on an effective working day outside personal time off and company closures.
[Book on non-working days](/using/schedule-work#book-on-non-working-days) explains the exceptions.

An over-capacity warning is for you to resolve; CapacityLens never moves work for you.
[Schedule and change work](/using/schedule-work) covers every field, repeat and gesture.

## Change the plan

Select a bar to edit its amount, dates, status, note or assignee, or to duplicate or delete it.
Drag a bar to move or reassign it, or drag an edge to change its dates. A reassignment checks the
new assignee's start date. Edits that keep the assignee skip the working-day and absence start
checks, but a changed placement must still satisfy their availability dates.

**Undo** and **Redo** reverse changes still in your undo history. Check the schedule afterwards: a
teammate's later edit is not undone.

Record time off and company closures on **Time off**, then check the affected weeks. Only Owners
and Admins can enter or see time-off notes.
[Time off](/using/time-off) covers repeats, conflicts and closures.

## Set your display and sign-in

**Settings → My display** changes this browser only. **Company setup** and **Scheduling features**
affect everyone, so check the plan after changing them. Week start and time zone are fixed when the
company is created. [Settings](/using/settings) explains each setting.

**Account**, at the bottom of the menu, shows your sign-in, its security controls and **Sign out**.
Ask an Owner or Admin if you are locked out. [Account](/using/account) explains sign-in, sign-out
and recovery.

## If something interrupts the work

<span id="a-booking-cant-start-on-the-selected-date"></span>

### Why can't a booking start on the selected date?

Read the form's error first: **Ignore working days** doesn't remove every date restriction. Check
the person's start and end dates, their working pattern and the company's working days, then start
on an allowed working day.

<span id="a-save-failed-or-another-person-changed-the-same-record"></span>

### What if a save failed or someone changed the same record?

If the change is unconfirmed, check the saved record after the planning data refreshes before
trying again. If a stale revision is refused, the refresh can replace the view without leaving a
lasting refusal message. Reopen the latest record before editing again. If the planning read fails,
use the recovery control shown. [Day-to-day FAQ](/using/faq) covers connection messages.

<span id="i-can-see-a-code-name-but-not-a-clients-real-name"></span>

### Why do I see a code name instead of a client's name?

Only the Owner sees confidential real names, whatever your role. Use the code name.
