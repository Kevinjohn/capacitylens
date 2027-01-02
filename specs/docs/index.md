---
title: Who's free next week?
description: See who is busy and who has room, week by week. Find your role and get started in a few short steps.
---

CapacityLens helps small agencies spot overloads and reassign work on one self-hosted schedule.

<nav class="demo-links" aria-label="Explore CapacityLens">
  <a href="./screenshots/resolve_overload.mp4">Watch demo</a>
  <a href="./self-hosting/install-with-docker.html#try-locally">Try locally</a>
  <a href="https://github.com/Kevinjohn/capacitylens">GitHub</a>
</nav>

<video controls muted playsinline preload="metadata" src="./screenshots/resolve_overload.mp4" aria-label="Jefferson is over capacity. Moving the yellow booking to Helena clears four red days." style="width: 100%; aspect-ratio: 16/9; border-radius: 8px;"></video>

See four red days clear in 18 seconds, or [watch the full walkthrough](./screenshots/demo.mp4)
to see how to add clients, projects and people. Both use fictional data.

Plan confirmed work, tentative bookings and time off together. Add freelancers and placeholders
without per-seat fees. You self-host with SQLite and keep your data. CapacityLens is free under
[GPL-3.0-or-later](https://github.com/Kevinjohn/capacitylens/blob/main/LICENSE.md).

**Using the published beta?** The schedule and capacity overview are in
[0.104.1-beta](https://github.com/Kevinjohn/capacitylens/releases/tag/v0.104.1-beta).
This guide also covers [features coming in the next release](https://github.com/Kevinjohn/capacitylens/blob/main/ROADMAP.md#merged-ahead-of-plan),
including CSV and Excel import with preview, company switching, company language settings
(English only) and the Owner's audit log.

**Trying the beta?** [Send feedback](https://github.com/Kevinjohn/capacitylens/issues/new/choose).
Tell us what you tried, what you expected and where you got stuck. Include your version and setup,
leave out customer data and [report security issues privately](https://github.com/Kevinjohn/capacitylens/security/advisories/new).

## Which one are you?

<span id="choose-your-guide"></span>
<span id="quick-start"></span>
<span id="technical-installation"></span>
<span id="owner-setup"></span>
<span id="admin-and-settings"></span>
<span id="day-to-day-usage"></span>
<span id="self-hosting-operations"></span>

**I manage the hosting.** Choose the installation guide for your release and run it on a Node 24 host.
You handle HTTPS, backups, upgrades and service health. [Start the installation](/self-hosting/)

**I own the company.** Create your sign-in, name the company in the browser and invite someone
to run it day to day. [Access your company](/owner/)

**I set the work.** You add the team, the clients and the projects, then book people onto work.
Five steps to a working schedule. [Get the schedule ready](/admin/)

**I just want to see my work.** You've been invited. Accept the invitation and your week is on
the first screen. [See your work](/using/)

Doing all of it yourself? Small agencies often do.
[The quick start](/getting-started/quick-start) covers installation, browser company setup and the first booking.

## How setup fits together

1. **The installer** puts CapacityLens on a server and sends the Owner a one-time setup link.
2. **The Owner** opens that link, chooses a password, creates the company and invites an Admin.
3. **The Admin** invites the team, adds the people to schedule and books the first work.
4. **Everyone else** accepts their invitation and opens Schedule.

One person can do every step. Each guide covers only its own step, so you never need to read
another role's guide first.

## More

<span id="not-sure-where-to-start"></span>
<span id="get-more-help"></span>
<span id="open-source-and-contributing"></span>
<span id="security-and-privacy"></span>
<span id="reference"></span>

- [What is CapacityLens?](/getting-started/what-is-capacitylens): what it does, what it leaves
  out and why.
- [Before you adopt](/getting-started/what-is-capacitylens#before-you-adopt): project status,
  getting your data out and where to get help.
- [How it compares](/getting-started/how-it-compares) with spreadsheets, Float, Forecast and
  Resource Guru.
- [Roles and permissions](/getting-started/roles-and-permissions): what each role can see and do.
- [Glossary](/reference/glossary): every term the guides use, in plain language.
- [Security and privacy](/security/): how CapacityLens protects your data and what it stores.
- [Open source and contributing](/open-source): CapacityLens is free software under GPL-3.0.
