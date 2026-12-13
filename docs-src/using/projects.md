---
title: Clients and projects
description: Recognise clients and their projects, find their scheduled work, and add or rename them, including private code names.
prev: false
next: false
---

# Clients and projects

Set up the clients and projects your bookings are made against. A client owns projects. A booking always uses an [activity](/using/activities) and may count
towards a project. Only an Editor, Admin or
Owner can add or change them.

## Browse clients

<span id="clients"></span>

![Active clients with colour swatches and actions to see bookings, edit or archive](../screenshots/flows/using_clients_1.png)

Open **Clients** to see them alphabetically. The built-in **Internal** client appears in the
project form and Schedule's **Filter by client**. The filter matches Internal projects and
projectless bookings with a known activity, including unattributed All projects work. The project
form hides the colour picker for Internal projects, which use neutral grey.

## Browse projects

![Projects with client names and actions to see bookings, edit or archive](../screenshots/flows/using_projects_1.png)

Open **Projects** to see them sorted by client, then by project, with the client in grey beside
each name. On narrow screens the client appears below the project.

Clients, Projects and each archived list show 25 rows at a time, with **Previous**, page numbers
and **Next** below a longer list. Above 10 rows a search field filters the list by name as you
type; on Projects it also matches the client name.

Select the calendar icon beside an active client or project to see its bookings on **Schedule**.
For example, the button beside LexCorp is labelled **View LexCorp in the schedule**. It replaces the previous Schedule filters.
Viewers can use it too. Select **Show filters** to change the selection or **Clear Filters** to
return to the full schedule.
See [Filter and search](/using/read-the-schedule#filtering-and-searching).

## Add a client or project

1. Open **Clients**, select **Add client** and give it a name and colour.
2. Open **Projects**, select **Add project** and choose its client. Every project needs one.

## Hide a client or project name

To hide a name from most of the team, such as an unannounced prospect, turn on **Use code name**
when you create or edit the client or project. Everyone below Owner sees the code name; only the
Owner sees both. A code name also sets the item's
alphabetical position. See [Roles and permissions](/getting-started/roles-and-permissions).

![The Add client form with the privacy explanation below the Code name input](../screenshots/flows/client_private_name.jpg)

## Archive or restore a client or project

Select the archive control on the row and confirm **Archive client?** or **Archive project?**
Archiving a client hides its projects and their bookings. Archiving a project hides its bookings,
including All projects bookings attributed to it. A notice after archiving a project shows how
many phases or bookings were newly hidden, when there are any.

Editors, Admins and Owners can select **Archived** on **Clients** or **Projects** when there are
records to recover. Select **Restore** on the archived item. Select **View archived parent** if a
row needs its parent restored first. Descendants and bookings return when their own status and
other dependencies allow it. Records independently archived or deleted stay inactive, and any
previous anonymisation remains in effect.

Next: [Schedule and change work](/using/schedule-work) — book against a project.

## Before clearing deleted-item recovery

![Confirmation showing the number of restorable items, Cancel and Save change](../screenshots/flows/restoration_cleanup_confirmation.png)

Changing client/project privacy or a code name, or an activity's kind, clears pending deleted-item
recovery copies for the whole company, including unrelated deleted items. If any exist, one
confirmation says **This change clears N restorable items**. Select **Cancel** to keep the draft
and recovery options, or **Save change** to save and clear those copies together. With none to
clear, or no change to those fields, the warning is skipped. Ordinary edits keep the copies.
