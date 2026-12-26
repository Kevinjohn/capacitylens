---
title: Owner FAQ
description: Answers to common questions about company setup, handing over to an Admin, and ownership.
prev: false
next: false
---

<span id="what-s-next"></span>
<span id="do-i-have-to-set-up-the-schedule-myself"></span>
<span id="can-i-have-more-than-one-owner"></span>
<span id="can-an-admin-transfer-ownership"></span>
<span id="why-do-some-actions-ask-me-to-confirm-my-sign-in"></span>
<span id="what-does-the-technical-installer-need-from-me"></span>

## Can I stop after I appoint an Admin?

Yes. Once their row in **Team & access** shows **Admin**, send them
[Get the schedule ready](/admin/). If you run the schedule yourself, follow that guide instead.

## Why is the Admin invitation still pending?

Ask whether the email arrived. If the invitation is still listed under **Invitations**,
select **Resend** to send a fresh link. Once they accept, they open the schedule as an Admin
without a separate approval.

## Does an Admin invitation transfer ownership?

No. An invitation gives someone the role in the invitation, but cannot transfer ownership. Only the
current Owner can choose an active Admin in **Manage ownership** and confirm the
transfer. You become Admin and the selected Admin becomes Owner immediately, without a separate
consent step. There is only ever one Owner; give other managers the Admin role.
[Transfer ownership](/owner/responsibilities#transfer-ownership)

## Why is there no Admin to choose as Next Owner?

Only an active Admin can be selected. Invite them as Admin first, then return once
they accept.

## What happens after I confirm the transfer?

The selected Admin becomes Owner and you become Admin immediately. There is no pending request for
them to accept.

<span id="can-i-change-the-week-start-timezone-or-language"></span>

## Can I change the week start, time zone or language?

The Owner can change the company's **Language** in **Settings → Data and support → Company
details** after confirming their password (English (`en`) is the only shipped language today). Week
start and time zone are chosen during company setup and have no ordinary edit controls afterwards; a
[full company import](/using/settings#beta-import-contract) replaces them with the values in the
file.

## Why can't I find Delete company?

The app keeps the company and its members while you can anonymise resource details. To retire the
installation and its data, ask the installer.
[Anonymise all people](/owner/responsibilities#anonymise-all-people)

## Why am I asked to confirm my sign-in?

Transferring ownership, changing the company language, replacing the schedule with **Import JSON**
and whole-company anonymisation need proof of your identity for each action.

## What does it cost?

Nothing. CapacityLens is free and open source (GPL-3.0), with no paid tier and no hosted version.
The only cost is the server it runs on ([host requirements](/self-hosting/install#host-requirements)).

## Is our client information private?

Your data stays on your own server. Your installer, who runs that server, can reach it. To hide a
sensitive client or project name from everyone except you, give it a
[code name](/using/projects#hide-a-client-or-project-name). [Privacy](/security/privacy) covers
what is stored and where.

## How do I see who's overloaded?

On **Schedule**, a day shows red when someone is booked for more than they can do.
[Overview](/using/overview) shows each person's free capacity week by week.

## How do we get our data out?

Open **Settings → Data and support → Import and export** and select **Export JSON**. The file holds
the company's scheduling records, such as people, clients, projects, bookings and time off, plus
the supported company settings. It can be imported into another CapacityLens installation. It does
not include identities, sessions or memberships. There is no CSV or spreadsheet export.

## My Admin is leaving. What do I do?

Invite the new Admin first. Then, in **Team & access**, open the departing Admin's **More actions**
and select **Suspend**: they are signed out at once and can no longer open the company, and their
record stays. Their
row on the schedule and their bookings are not affected.
[Stop access](/admin/invite-teammates#stop-access) explains how to bring them back.

## What if I leave?

Hand the company to an Admin with a [transfer of ownership](/owner/responsibilities#transfer-ownership).
