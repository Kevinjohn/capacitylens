---
title: Quick start
description: The whole setup on one page, for the person doing all of it. Install, create the company, add your people and work, and make the first booking.
---

# Quick start

<span id="get-started-quickly"></span>

Whoever manages your hosting installs CapacityLens. The company Owner then names the company
and prepares the schedule, or hands that work to an Admin. One person may hold these roles;
hosting maintenance still needs someone with the technical skills.

## Install it

You need a server with Node 24, a hostname and an HTTPS proxy on the same machine. For a release
with a repository-based installation, follow the sequence below. Managed hosts must support the
required process and storage.

<div class="steps">

1. **Choose your release and its installation guide.** Start with
   [Install CapacityLens](/self-hosting/install#choose-instructions-for-your-release).
   For repository-based installation, clone that tag into `/opt/capacitylens`, install the locked
   dependencies and use the [production build command](/self-hosting/install-without-docker#clone-install-and-build).

2. **Configure and start it.** Write the environment file, run `node ace.js app:upgrade` and start
   the service under systemd behind your HTTPS proxy. The
   [installation guide](/self-hosting/install-without-docker) gives the exact commands.

3. **Hand over the setup link.** Print a one-time setup link with the bootstrap command in the
   guide. If you are the Owner, open it in your browser. Otherwise, send it privately to the Owner,
   who opens it.

</div>

[Install CapacityLens](/self-hosting/install) has the exact commands for a managed host and
for your own Linux server.

## Access a company

<div class="steps">

1. ![Accept invite page for Company setup with Name and Password fields and Accept invitation](../screenshots/steps/owner_setup_sign_in_form.png)

   **Sign in.** The setup link opens **Accept invite**. Enter your **Name** and a **Password** and
   select **Accept invitation**.

2. **Create the company.** On **Set up your company**, enter **Company name** and select
   **Create company**. Schedule opens with you as Owner; no server restart is needed.

</div>

[Access your company](/owner/) covers first-company setup.

## Make the schedule yours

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

   <span id="first-booking"></span>**Book the work.** Open **Schedule** and drag across some days
   in the person's row. Choose the project and activity, then select **Save**.

5. ![Bruce Wayne's schedule row with the saved booking bar and his utilisation](../screenshots/steps/quick_start_first_booking.png)

   **Move it.** Drag the bar to another day or another person. **Undo** puts it back.

</div>

That's a working schedule.

<span id="the-getting-started-checklist"></span>

## Follow the Getting started checklist

<span id="make-your-first-schedule-useful"></span>

![Getting started progress at 0/5 with the five setup milestones on Schedule](../screenshots/flows/getting_started_five_steps.png)

**Getting started** on Schedule ticks off these five steps as you go, in any order, and leaves
when all five are done, or earlier when an Owner or Admin dismisses it. **Show me around** starts a short tour.

Steps complete from the company's records, including imported ones. Internal work doesn't count
towards the client or project steps. Editors can open and close the checklist; Viewers don't see
it. An Owner or Admin can dismiss it for everyone, and is asked to confirm if steps remain.

## Bring in the team

Open **Team & access**, select **Invite someone**, choose a role and enter their email. Most
people need **Viewer**; give **Editor** to anyone who books work.
[Get the schedule ready](/admin/) covers roles, settings and linking each invitation to the
right row on the schedule.

Before you rely on it, [check your backups](/self-hosting/backups-and-restore).
