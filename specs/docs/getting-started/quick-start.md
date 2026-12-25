---
title: Quick start
description: The whole setup on one page, for the person doing all of it. Install, create the company, add your people and work, and make the first booking.
---

<span id="get-started-quickly"></span>

Whoever manages your hosting installs CapacityLens. The company Owner then names the company
and prepares the schedule, or hands that work to an Admin. One person may hold these roles;
hosting maintenance still needs someone with the technical skills.

## Install it

Start with [Install CapacityLens](/self-hosting/install) to check host requirements and choose between native Linux and Docker Compose.

<div class="steps">

1. **Install and build.** Clone the release tag into
   `/opt/capacitylens`, install the locked dependencies and use the
   [production build command](/self-hosting/install-without-docker#2-install-from-a-pre-built-release-tarball-recommended).

2. **Configure and start it.** Follow the [native installation guide](/self-hosting/install-without-docker) to configure the service and run it behind your HTTPS proxy.

3. **Hand over the setup link.** Print the one-time setup link. If you are the Owner, use it in your browser. Otherwise, send the unused link privately to the Owner.

</div>

## Access a company

<div class="steps">

1. ![Accept invite page for Company setup with Name and Password fields and Accept invitation](../screenshots/steps/owner_setup_sign_in_form.png)

   **Sign in.** The setup link opens **Accept invite**. Enter your **Name** and a **Password** and
   select **Accept invitation**.

2. **Create the company.** On **Set up your company**, enter **Company name**, choose **Week starts on** and **Time zone**, and select
   **Create company**. Check both calendar choices first. You can’t edit them later in Settings. Schedule opens with you as Owner.

</div>

[Access your company](/owner/) covers first-company setup.

## Make the schedule yours

To try a booking before adding a client, follow **Getting started → Make a first booking**.
Add a person, create an **Internal** activity and book it on that person’s row.
**Optional client work** covers the other two steps. You can add the client and project later.

<div class="steps">

1. ![Add resource form: Working days with Full day for Monday to Friday, Not working at the weekend, and Save](../screenshots/steps/quick_start_add_resource_working_days.png)

   **Add a person.** First set how work is entered and which days your company works under
   **Settings → Company setup** ([Choose company settings](/admin/company-settings)). Then open
   **Resources**, select **Add resource**, enter their name and working days, and select
   **Save**.

2. ![Add project dialog with Project Watchtower, Client set to Queen Consolidated, and Save](../screenshots/steps/quick_start_add_project_dialog.png)

   **Add a client and a project.** Open **Clients** and select **Add client**. Then open
   **Projects**, select **Add project** and choose that client.

3. ![Add activity dialog with Design, Kind set to Project-specific, Project Watchtower and Save](../screenshots/steps/quick_start_add_activity_dialog.png)

   **Add an activity**, the kind of work being booked. Open **Activities**, select **Add
   activity**, choose **Project-specific** and pick the project.

4. ![New allocation for Bruce Wayne dialog with Project Watchtower, Design, start date, days of work, Status and Save](../screenshots/steps/quick_start_new_allocation_dialog.png)

   <span id="first-booking"></span>**Book the work.** Open **Schedule** in **Work** mode and drag across some days in the person’s row. You can also select **+** on that row to start from one date at the left edge of the view. Choose the project and activity, then select **Save**.

5. ![Bruce Wayne's schedule row with the saved booking bar and his utilisation](../screenshots/steps/quick_start_first_booking.png)

   **Move it.** Drag the bar to another day or another person. **Undo** puts it back.

</div>

That's a working schedule.

<span id="the-getting-started-checklist"></span>

## Follow the Getting started checklist

![Getting started with three first-booking steps, optional client work and Explore with example data](../screenshots/flows/getting_started_first_booking.png)

<span id="make-your-first-schedule-useful"></span>

**Getting started** on Schedule tracks the required first booking: add a person, add an activity and
schedule work for that person. An Internal activity lets you start without a client. Client and
project setup is optional and does not delay completion. Editors can open and close the checklist.
Owners and Admins can dismiss it for everyone and are asked to confirm. **Show me around** starts a
short tour.

Eligible Owners and Admins can also choose **Explore with example data**. Confirming adds fictional
people, a client, a project and bookings as ordinary editable company records. They appear in the
schedule with anything you add later. You can archive the people, client and project and delete
the bookings. The checklist stays hidden until the schedule summary is available. If planning fails to
load, use the [planning alert](/using/read-the-schedule#recover-from-a-planning-error) to try again.

## Bring in the team

Open **Team & access**, select **Invite someone**, choose a role and enter their email. Most
people need **Viewer**; give **Editor** to anyone who books work.
[Invite teammates](/admin/invite-teammates) covers invitations, approval and linking a membership to a scheduled person after they join.

Before you rely on it, [check your backups](/self-hosting/backups-and-restore).
