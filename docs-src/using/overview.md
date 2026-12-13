---
title: Overview
description: See who has room for more work, comparing free capacity, tentative work and overbooking week by week across four, eight or twelve weeks.
prev: false
next: false
---

# Overview

See who has room for more work, one week per column. By default only Owners and Admins can open
it.

![Overview ledger showing each person's free days out of capacity for this week and the next three weeks, grouped by discipline](../screenshots/flows/using_overview_1.png)

Open **Overview**, above **Schedule** in the left menu. It opens in **Ledger** with the rest of
this week and the next three weeks. If the company date is still loading, the table waits for it.
If that read fails, the planning error appears above the page.

If Overview is missing from your menu, your company restricts it; see
[Control who opens Overview](#control-access). It shows no capacity figures in Blocks mode: switch
to Hours or Days in **Settings** to use it.

## Read a week

![Overview ledger with the Totals row on, showing each person's free days out of capacity for four weeks, red overbooked figures and grey tentative hatches](../screenshots/flows/capacity_overview.png)

People are grouped by discipline, with **Unassigned** for people without one. With disciplines
off, the fallback is **Overall**. Either fallback splits into **Studio** and **Supplementary**
when an active Supplementary person exists. External parties and inactive people are excluded.
Overview uses the same working patterns, time off and closures as Schedule.

Each cell shows free days out of that week's capacity, such as **2d / 5d**. The bar beneath fills
with the displayed free days as a share of capacity:

- green when at least 80% of the week is free;
- amber when at least 40% is free;
- red when less than 40% is free.

Grey hatching after the free portion is tentative work. **No capacity** means there are no working hours and no excess bookings that week. A muted dash means the display rounds free time to zero. This includes weeks with less than
a quarter-day free. An overbooked week shows the overbooked days in red instead of the
capacity figure. The bar shows free time and tentative demand. The legend beside the toolbar filters
explains the bar colours and hatching. Hover over a cell for the full breakdown.

Free capacity rounds down to the nearest quarter-day and overbooking rounds up. Weekly totals
combine unrounded hours before the result is formatted.

With placeholders turned on, their bookings appear as **Unassigned demand**. It rounds up to the
nearest quarter-day, doesn't count as people capacity and has no bar.

Select the avatar beside a name to open that person's
[work list](/using/read-the-schedule#your-work-list). It covers their own four weeks, not
Overview's columns, and leaves the table as it was.

## Look further ahead

![Overview with 12 weeks selected in Load curve mode and tentative work visible](../screenshots/flows/using_overview_2.png)

Choose **8 weeks** or **12 weeks** to add more weeks, and scroll across to reach them. Weeks follow
the company's Monday or Sunday start, and each heading shows its dates. The headings stay visible as
you scroll down through a long roster. The subtitle under the title names the range in use. The
choice returns to **4 weeks** when you reopen or reload the page.

**Load curve** replaces the figures with a vertical fill that rises with each person's free share,
tentative hatching above it. Hover over a cell for its figures, or return to **Ledger**.

## Filter the table

**Tentative** starts on. Turn it off to count confirmed and completed bookings only, for people
and unassigned demand.

**Has availability** shows only people with at least 0.25 free days in a displayed week.
Placeholders stay when they have demand in the displayed weeks. If no rows match, **No people match
this view.** appears across the table.

## Show weekly totals

Turn on **Totals** to add a row above the table. It includes people who pass the current filter,
even in collapsed groups. Each week gives:

- the percentage of their combined capacity committed to confirmed work;
- their combined free days, or the excess days in red when overbooked;
- a bar with confirmed work in blue and tentative work as grey hatching.

When there are no working hours, **No capacity** replaces the percentage. Any excess days still appear in red.

The percentage turns red once confirmed and tentative work together reach 90% of the week. Hover
over a total for the days behind it.

## Find available capacity

In Overview, turn on **Has availability**.

![Schedule with Weeks visible, Today, Show filters and utilisation](../screenshots/flows/using_read_the_schedule_1.png)

Without Overview, open **Schedule** and use **Today** and **Weeks visible** to choose the period.
**Show filters** narrows it by person, discipline, client, project or activity. Then read each
person's utilisation; [Spot overwork](/using/read-the-schedule#reading-overwork) explains what an
empty day does and doesn't prove.

## Control who opens Overview

<span id="control-access"></span>

An Owner or Admin can open **Settings**, find **Overview access** and choose **Admins**, **Admins &
Editors** or **Everyone**. This applies to both the menu link and the `/overview` address.

It controls who can open the page, not who can see the data: everyone in the company already sees
the same bookings and resources on Schedule.

Next: [Schedule and change work](/using/schedule-work) — book the person with room.
