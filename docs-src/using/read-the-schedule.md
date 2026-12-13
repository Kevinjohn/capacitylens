---
title: Schedule
description: Find your four-week work list, then read the grid's rows, columns, bars, utilisation, time off and filters.
prev: false
next: false
---

<span id="read-the-schedule"></span>
<span id="steps"></span>

# Schedule

Schedule shows the visible resources’ bookings and time off, day by day. Use it to find your own work and
see who is busy.

![Schedule showing Today, two weeks of bookings and the avatar button beside each person](../screenshots/flows/using_read_the_schedule_1.png)

Open **Schedule** in the left menu. Select the avatar beside your name to open your work list. Hovering over the avatar or focusing it with the keyboard turns it into an eye icon. The screenshot shows a Schedule with editing controls, which are available to people with edit access.

## See your own work

<span id="your-work-list"></span>

![Bruce Wayne's four-week schedule drawer showing bookings and holiday](../screenshots/flows/using_read_the_schedule_2.png)

The work list combines your bookings and personal time off for the current company week and the
following three weeks. It opens over the grid and works for anyone's avatar, not only yours.

The range is fixed. Panning, zooming or filtering the grid doesn't change it, and the list still
shows work that a search, filter, **Tentative** setting or draw mode hides on the grid. Company
closures and ordinary non-working days are left out.

Each booking shows its activity and dates, plus its project and client when available. Hours and Days bookings for people and placeholders show daily hours. A booking note appears when set, and **Task** appears when set and enabled by the company. Time off shows its type and dates. Owners and Admins can also see any time-off note. Entries sort by start date, then end date. Use **Close** or press **Escape** to return to Schedule.

## Check a booking's details

![One booking with its hover or keyboard-focus details visible](../screenshots/flows/using_read_the_schedule_3.png)

In **Work** mode, hover over a booking or focus it with the keyboard to see its details. If your role allows
editing, select it to open its form.

## If your work is missing

Select **Show filters** and search for your name, or check for an active client, project or
activity filter. **Clear Filters** removes them. **Today** returns to the current week.

If you still can't find yourself, ask your Admin to check your access and schedule.

## Find a person's row

![The Schedule view with people grouped by discipline, allocation bars, over-allocated days in red, utilisation percentages, a holiday block and placeholder rows](../screenshots/flows/schedule.jpg)

Rows can represent [people](/reference/glossary#person), [placeholders](/reference/glossary#placeholder) or external parties. A placeholder row says **Placeholder** and has a faint diagonal hatch on its header.

When your company uses [disciplines](/reference/glossary#discipline), rows with a discipline are grouped under it. When engagement grouping is active, Studio people come before Supplementary people within each discipline, with favourites first within each set. Otherwise, favourites come first across the group. People within each set are alphabetical, and placeholders come last. Favourites are shared across the company. Favourite external parties lead the **External party** group.

When disciplines are off, people move into **Studio** and **Supplementary** bands, with **External
party** last. People without a discipline also fall back to these bands, after the
discipline groups. A team with no active Supplementary people gets one band instead:
**Unassigned** when disciplines are on, or **Resources** when they are off.

Empty groups are omitted. Select a group heading to collapse it, and again to expand it. A collapsed group shows its hidden row count, such as `4 hidden`. An expanded group with tracked resources shows their average when **Show Discipline Utilisation** is on. The **External party** group has no average. On narrow screens the group heading shows just the percentage or hidden row count beside the name.

## Change the weeks on screen

Use **Prev** and **Next** to move one week at a time. **Today** returns to the current
company week. A blue highlight and vertical line mark today when it’s in view.

**Weeks visible** sets the zoom and utilisation window to one, two, four, six or eight weeks.
Day columns have a minimum width, so fewer days may fit on a narrow screen. The controls wrap
above the grid and week labels replace day labels when space is tight. Resizing keeps the
same week in view.

Scroll horizontally to see more dates. The view normally settles at the configured start of
a week. After dragging, it may stay between weeks until you scroll again.

When the base day width reaches 18 pixels, unavailable days are tinted. An otherwise available **Half day** tints the bottom half of its cell. The half-day shading leaves the whole cell available for interaction.

![The two-week schedule with the lower half of Diana Prince's unobscured Wednesday cell tinted to show her saved half-day working pattern](../screenshots/flows/schedule_half_days.jpg)

Days before a person's **Start date** or after their **End date** are also shaded at that zoom. Those days have zero capacity. Existing bookings stay visible so you can review them. The drawing gesture checks the working pattern, time off and closures separately, and saving a booking checks its placement against those date bounds.

## Read a booking bar

A [booking](/reference/glossary#booking) is a bar across the days it covers, coloured by project or
[activity](/reference/glossary#activity):

- **Confirmed**: a plain, solid bar. New bookings start confirmed.
- **Tentative**: a dashed border and light diagonal hatch.
- **Completed**: a checkmark before the label when it fits.

Overlapping bars occupy separate lanes on a resource row. A note adds a bullet to the bar label when there is room.

The label also shows the client and project name unless you turn off **Show client name** or
**Show project name** under **Settings → Allocation labels on this device**. It shows hours per
day, except on external parties' rows and in companies that plan in Blocks, which book no hours;
see [Schedule and change work](/using/schedule-work).

Bookings created with **Repeat** show a small repeat cue at the start of each linked bar when its inset width is at least 48 pixels. In **Work** mode, hover or focus the bar to see the last date in the series. Each occurrence can still be edited on its own.

![The schedule with repeat cues at the start of two linked CMS Review allocation bars for Clark Kent](../screenshots/flows/schedule_repeat_cue.jpg)

When your company turns on the [task field](/using/settings#allocation-task-field), a booking can
carry a short **Task**, shown above Notes in its details and in the work list.

## Spot overwork

<span id="reading-overwork"></span>

- The **utilisation percentage** beside each tracked resource covers the selected window and excludes dates with zero availability. At 100% a person
  is fully booked. It turns bold and red when the person is over capacity, with more booked time
  than available time, within the next 14 days, whatever you are viewing.
  [My display](/using/settings#my-display) can also show a total headed **Utilisation · {span}**, the mean across the tracked rows included by the current Schedule filters, including collapsed rows, and averages for eligible expanded groups.
- A red band under the bars marks each day a person is booked for more than their available time.

Changing **Weeks visible** changes the date range used to calculate the percentage.
The red 14-day warning doesn't move when you zoom. Blocks don't measure capacity.

An empty day is not proof of free time: working patterns, closures and time off also count.

A red day means over capacity that day; a red percentage means over capacity within 14 days. A red
**Clear Filters** only means filters are on. The glossary entry [red](/reference/glossary#red)
lists every meaning, including Overview's.

## See time off and closures

[Time off](/using/time-off) is a hatched block with no project colour, on the same row as work.

A company closure is one named band across every person and placeholder it covers. Personal time
off stays visible where it overlaps.

![The Schedule filtered to LexCorp, with a Christmas & New Year shutdown band across the team, their overlapping allocations marked red, and the Justice Society partner studio's booking outside the band](../screenshots/flows/schedule_closure_band.jpg)

With Hours or Days, an overlapping date turns red when its booked load exceeds available capacity. With Blocks, an overlap itself triggers the red marker.
[Resolve time off that overlaps work](/using/time-off#time-off-and-allocations) explains how each unit shows it.

## Filter and search

<span id="filtering-and-searching"></span>

Select **Show filters** in the toolbar to open the filter row.
**Hide filters** closes it without clearing anything. When filters are active, the toolbar
keeps one selection in view and shows how many others apply. For example, a project name
followed by **+1** means another filter also limits the results. Select **Show filters** to
inspect them or **Clear Filters** to remove them without reopening the row.

![Schedule with edit access, showing person search, filters, Work and Time off draw modes, and Clear Filters](../screenshots/flows/schedule_filters_open.png)

Search people on the left. On the right are the discipline, client, project and activity filters,
and the **Tentative** pill. With edit access, the toolbar also shows **Undo** and **Redo**, and the filter row includes the **Work** / **Time off** draw mode.

The project menu starts with **All projects**, then sorts projects by displayed client and project names. Choosing a client limits the choices and clears an incompatible project. If someone moves the project you already selected to a different client, the choice stays visible so you can change it. **All clients** clears both client and project. A committed restriction turns **Clear Filters** red.

![The Schedule filtered to a project, with Clear Filters active in red](../screenshots/flows/schedule_filter_project.png)

With a client, project or activity selected, turn on **Show unallocated** to bring back people
with no matching work. Their rows are dimmed and can still show unrelated bookings allowed by **Tentative**.

![A project filter with Show unallocated selected and Diana Prince shown dimmed](../screenshots/flows/schedule_filter_unallocated.png)

**Clear Filters** resets the search, every dropdown and **Show unallocated**, and turns
**Tentative** back on. An overlong-paste message can remain until you edit the search or close the filter row.

With edit access, use **Undo** or **Redo** in the toolbar. The keyboard shortcuts are **Ctrl+Z** and **Ctrl+Shift+Z** (**⌘Z** and **⌘⇧Z** on macOS).

## Open the company workspace

When you open a protected page, the app checks your session first. Use **Try again** if that check fails. Once signed in, the workspace checks which company you can open. If that check fails or no company can be selected, **No company access** offers **Check again** and **Sign out**. An eligible **Account** page can open without a selected company. Schedule, Capacity Overview and Time off also wait for the company date. If the first planning read fails, the page content stays hidden and the planning alert explains the failure.

## Jump to a page with the command palette

Select **Search** in the sidebar, or at the top of the page on a phone. You can also press
**⌘K** on macOS or **Ctrl+K** on Windows and Linux, even from a text field. Finish any text
composition, save or cancel pending edits and close other dialogs first.

With no query, **Pages** lists the destinations available to you. Type a page name, person,
client, project or date to narrow the results. Choosing a client or project clears the previous
Schedule filters and applies that choice. If a person’s row is hidden in a collapsed group,
expand that group to complete the jump. Press **Escape** or select outside the palette to close it.

## Recover from a planning error

An alert above the page can report a planning read failure, a refused write or a change the app can’t yet confirm. If a previous schedule is available, it can remain visible while the app checks again. An accepted booking change may stay faded while the app retrieves the confirmed rows. Planning writes remain unavailable while the app needs fresh data. A later session check can retry the read.

If someone else changed the schedule first, the app can restore the newest rows without a separate warning. Check where the booking ended up before trying your change again. If a change is still unconfirmed, check the schedule after it reconnects before repeating the action.

Next: [Schedule and change work](/using/schedule-work) — book and move work.
