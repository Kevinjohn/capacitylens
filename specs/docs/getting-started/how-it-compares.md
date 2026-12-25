---
title: How it compares
description: A factual comparison of CapacityLens with a spreadsheet, Float, Forecast and Resource Guru, including when each is the better choice.
---

# How it compares

Pick the tool that fits how your agency plans. CapacityLens answers one question: who is free
next week?

| Tool | Granularity | What it tracks | Hosting | Price model | Pick it when |
| --- | --- | --- | --- | --- | --- |
| Spreadsheet | Whatever you lay out | Whatever you type | A file you share | No licence fee | You have a handful of people and one person keeps the sheet up to date. |
| Float | Hours or percentages | Scheduling, capacity, and time tracking on its higher plan | Hosted by the vendor | Per scheduled person, per month | You want hour-level scheduling or time tracking in the same tool. |
| [Forecast (Harvest)](https://www.getharvest.com/forecast) | Days and hours on project timelines | Assignments, workload, and scheduled against actual time through Harvest | Hosted by the vendor | Paid subscription; see [Harvest Forecast pricing](https://www.getharvest.com/forecast/pricing) | You already track time and budgets in Harvest and want planning beside it. |
| Resource Guru | Hours per booking | Bookings of people and other resources, including repeat and multi-resource bookings | Hosted by the vendor | Per person, per month | You book rooms, equipment or vehicles as well as people. |
| CapacityLens | Weeks on screen; bookings are date ranges with a daily amount | Who is booked, free or over capacity; time off; rotating freelancers, contractors and placeholders | You host it; the demo runs on your own computer | Free software under GPL-3.0 with no paid tier and no per-seat fee; you pay only for your own server ([host requirements](/self-hosting/install#host-requirements)) | You are a small, tactical agency (~3–20 perm staff plus rotating freelancers) that wants a forward-looking capacity view with no per-seat penalty, no budgets or timesheets, and your data on your own server. |

Competitor facts checked 2026-10-01. Vendors change their plans, so check their own pages before
you decide.

## When to graduate to a paid SaaS

Float, Harvest Forecast, Runn and Resource Guru are genuinely worth paying for once you reach
roughly 20–30 permanent staff or need budgets, timesheets, hour-level booking, SSO, two-way
integrations or managed hosting. CapacityLens is built for the stage before that — particularly when
per-seat pricing punishes an agency with a lean core and rotating freelancers — and lets you export
your full data as JSON whenever you are ready to move on.

## What CapacityLens leaves out

CapacityLens does not track budgets, timesheets or tasks, and it does not schedule by the
hour. Forward-looking capacity (*"when will we have room?"*) and backward-looking actuals (*"what
happened against budget?"*) are kept separate on purpose. If you need both in one hosted tool, one
of the tools above is the better choice. [Philosophy](/reference/philosophy) explains why.

## What you'd give up

Compared with a paid, hosted tool:

- No hosted version: you or someone you trust runs the server.
- No two-way sync or importer from other scheduling SaaS tools. You can import people, clients and
  projects from CSV files using starter templates and a dry-run preview; full JSON import moves
  complete schedules between CapacityLens installations.
- Scheduling alerts appear in the app. Email handles invitations, address confirmation,
  password recovery and notices after a password change, password reset, account deletion or
  ownership transfer.
- No calendar sync and no integrations: there are no API keys, webhooks or documented public API.
- One report: the [Overview](/using/overview), which shows each person's free capacity week by
  week.

<span id="what-s-next"></span>

Next: [Try the demo](/getting-started/try-the-demo) — see it running with demo data in about two
minutes.
