---
title: What is CapacityLens?
description: A shared, week-by-week view of who is busy, who has room and who is about to be overloaded, for small agencies.
---

# What is CapacityLens?

![The Schedule view with people grouped by discipline, allocation bars, over-allocated days in red, utilisation percentages, a holiday block and placeholder rows](../screenshots/flows/schedule.jpg)

CapacityLens is a shared schedule for a small agency: self-hosted resource scheduling and
capacity planning, by the week. It answers one question: who is free next week?

## Why it exists

At most small agencies, that answer lives in one person's head or a spreadsheet only they
understand. Work gets promised to people who are already full. Spare time nobody noticed goes
unsold. Someone finds out about a new project the week before their holiday.

CapacityLens puts the whole team on one screen that everyone can read, so you can see trouble
coming and move work around before it lands.

The **How CapacityLens works** introduction can be reopened from **Help**.

## What you get

- **The weeks ahead at a glance.** Show 1, 2, 4, 6 or 8 weeks, filtered by client, project or
  activity.
- **Early warning.** Days when someone has more work than time show in red, and a separate
  warning looks two weeks ahead for problems not yet on screen.
- **How full everyone is.** A [utilisation](/reference/glossary#utilisation) percentage beside
  each name, for the weeks on screen.
- **Time off in the same picture.** Each person's time off and company closures sit beside the work, so they
  stop being a surprise.
- **Work you haven't won yet.** Tentative bookings, [placeholders](/reference/glossary#placeholder)
  for roles you haven't filled, and external parties who don't count against your team's capacity.
- **Your own server.** Your data stays in one file on a server you control.

It is free and open source (GPL-3.0). There is no paid tier and no hosted version: you run it on
your own server, and the only cost is that server ([host requirements](/self-hosting/install#host-requirements)).

## What it leaves out

CapacityLens does not track tasks, tickets, deadlines, budgets or timesheets, and it doesn't
schedule anyone by the hour. If you need those, use a tool built for them;
CapacityLens is the view you check first.
[Philosophy](/reference/philosophy) explains why.

You can import people, clients and projects from CSV files with starter templates and a dry-run
preview in Settings, then book the coming weeks in the schedule. Full JSON import moves complete
schedules between CapacityLens installations.
[Moving from a spreadsheet](/admin/#moving-from-a-spreadsheet) walks through the recommended order.

## Alternatives and when to graduate

Float, Productive, awork, Runn, Teamwork, Resource Guru and eResource Scheduler are genuinely good
tools, and each covers several jobs such as budgets, timesheets, project management and reporting.
Once an agency reaches roughly 20–30 permanent staff and needs those features, paying for one of them
is usually worth it.

CapacityLens is built for the stage before that: small, tactical agencies — often a lean core of
~3–20 permanent staff supported by rotating freelancers and contractors — where per-seat SaaS
pricing punishes a fluid roster and full agency suites are overkill. It answers the forward-looking
question (_"if things stay the same, when will we have room?"_) on a server you run, with no
licence fee. If nobody wants to run a server, or you already need budgets, timesheets, hour-level
booking, SSO or two-way HRIS/calendar sync, choose a hosted SaaS tool instead.
[How it compares](/getting-started/how-it-compares) sets Float, Forecast and Resource Guru beside it.

## Who it's for

Agency owners, studio and operations leads, and project managers at small, tactical agencies: the
people asked "can we take this on?" who need an honest, forward-looking answer the whole team can
see without paying per seat for every rotating freelancer or placeholder. Everyone else on the team
uses it to see their own week.

## Before you adopt

- **Leaving.** Your data is one SQLite database file on your server, and **Export JSON** in
  Settings downloads the company's scheduling records. The GPL lets anyone continue the code.
- **Status.** Beta (`0.104.1-beta`). Until the first stable release each beta is a fresh install:
  move planning between betas with a JSON export, not an in-place upgrade.
- **Outside services.** Email delivery is the only one. Invitations, address confirmation,
  password resets and account and ownership notices are sent by email.
- **Support.** Community help on a best-effort basis, with no guaranteed response time.
  [Get help](/open-source#get-help) explains where to ask.

<span id="the-scaling-ladder"></span>
<span id="get-started"></span>

Next: [Choose your guide](/#which-one-are-you) — start with your role.
