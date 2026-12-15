---
title: Time off
description: Check, record and repeat time off and company closures so the schedule shows real availability.
prev: false
next: false
---

# Time off

Record time off and company closures so the schedule shows who is really available.
Everyone can see time off; only an Editor, Admin or Owner can add or change it. There is no role
for entering only your own holiday, so a Viewer asks whoever books work to add it.

![Company closures above personal time off, with separate actions and dates grouped by person](../screenshots/flows/using_time_off_1.png)

Open **Time off** to see company closures and personal time off together. Choose
**Company closures** or **Personal time off** to work on one list. Select **All** to see
both again. Each list keeps its search and page, and Back and Forward revisit earlier selections.

## Find time off on Schedule

![Schedule showing the same personal time off beside planned work](../screenshots/flows/using_time_off_2.png)

The same time off appears as a hatched block with no project colour, on the same row as your work.
The Schedule block shows the type when there is room, and the work list shows the type and
dates. Time-off notes in the work list are visible only to Owners and Admins.

External parties have no capacity, so they can't have personal time off and closures don't cover
them. [Resources](/using/resources) explains external parties and placeholders.

## Record time off

![Personal time off with Add time off, search and entries grouped by person](../screenshots/flows/using_record_time_off_1.png)

1. Open **Time off** and select **Add time off**.
2. Choose **Resource**, **Start**, **End** and **Type**: holiday, sick, unpaid or other. If you
   choose a start date after the current end, **End** moves to match. You can also enter **End**
   first and keep it by choosing an earlier start. The form shows the inclusive day count for
   a valid range.
3. Leave **Repeat** as **Doesn’t repeat**, or choose a pattern and set **Repeat until**. The
   preview shows the count and final entry. Select **Show all dates** to inspect every range.
4. Owners and Admins can enter an optional **Note**, such as "Conference" or a return date.
5. Select **Save**.

![Owner or Admin Add time off form with Resource, Start, End, Type, Repeat, Note and Save](../screenshots/flows/using_record_time_off_2.png)

The time off appears as a hatched block on the person's row, and those dates have no available
capacity.

### Draw time off on Schedule instead

On **Schedule**, select **Show filters** and choose **Time off** beside **Work**. Select **+** on a
person's row or drag across the dates. **Add time off** opens with the person and dates filled
in. Switch back to **Work** after saving.

![The schedule with draw mode switched to Time off: work allocations dim and a holiday block is highlighted](../screenshots/flows/timeoff_draw.jpg)

## Repeat personal time off

![The Add time off form previewing seven two-day holiday entries, with every generated date range expanded](../screenshots/flows/timeoff_repeat_form.jpg)

Weekly repeats run every one, two, three or four weeks. Monthly repeats use either the same date or
the last matching weekday:

- A same-date repeat keeps its date after a shorter month: 31 January, 28 February, then 31 March.
- For the last Friday of each month, start on the last Friday of the first month and choose
  **Monthly on the last Friday**. CapacityLens never moves the first entry for you.

**Repeat until** includes an entry that starts on that date, so a multi-day entry can finish after
it. The suggested and latest cutoff is the end of the starting month plus eleven more months. Every
repeat must create between 2 and 54 entries.

Each entry keeps the original span of calendar days, even across weekends, holidays or non-working
days. Overlapping time off is allowed; nothing is merged or skipped.

Saving creates every entry together. After that, every entry is independent: it has its own row,
**Edit** and **Delete** on the Time off page, and changing one leaves the others alone. Repeat
controls appear only when adding.
Deleting an entry removes just that entry. **Undo** restores it within the current page session for
up to two hours after deletion; **Redo** removes it again. Undo creates a new Redo entry with its own
two-hour lifetime.

![Seven weekly three-day entries listed separately for Diana Prince, each with its own Edit and Delete buttons](../screenshots/flows/timeoff_independent_entries.jpg)

All the entries still appear on the person's single row on Schedule.

![The eight-week schedule showing seven separate Holiday blocks together on Diana Prince's single row](../screenshots/flows/schedule_repeated_timeoff.jpg)

## Review current and upcoming time off

The Time off page lists entries ending on or after the start of the current company week. Older
entries are kept but not shown.

Personal entries are grouped by person, alphabetically, then by date. Entries whose resource is missing from the loaded data fall into a final **(unknown)** group. Placeholder time off follows the company's
**Show placeholders** setting.

Personal time off shows 25 entries at a time; a person whose entries continue on the next page
keeps their heading on both. Above 10 entries a search field filters them by the person's name.

## Plan a company closure

With more than 10 upcoming or current closures, use **Search Company closures** to find one
by name. Each page shows up to 25 closures. Searching returns you to the first page.

Under **Company closures**, select **Add closure**. Enter a name and the start and end dates. Dates
are inclusive and literal: a span through a weekend covers Saturday and Sunday. As with personal time
off, **End** moves to match **Start** only if you move **Start** past it.

A closure applies to every person and placeholder, including people added later, with no personal
exceptions. On Schedule it is one named band across their rows.

Covered availability drops to zero. Existing bookings keep their dates and hours, and conflicts
appear in red. Deleting or shortening the closure makes capacity available again where working
days, other closures and personal time off allow it.
If you remove a closure by mistake, **Undo** restores that closure in the current page session for
up to two hours after deletion. The Redo entry created by Undo has its own two-hour lifetime.

A closure is a dated, whole-day, one-off event. The company's non-working weekdays, set in
[company-wide working days](/using/settings#company-wide-working-days), are different: bookings
skip them unless a permitted override applies. The start and overlap rules for closures and
personal time off are below.

## Resolve time off that overlaps work

<span id="time-off-and-allocations"></span>

Existing bookings stay in place when you add time off or a closure. For people and placeholders,
new bookings, copies and reassignments must start outside personal time off and company closures.
**Ignore working days** still respects those absences. The first occurrence of a work repeat
follows the start rule. Later occurrences and later days in a booking can overlap those dates, and
a successful booking save can show an advisory.

Hours and Days show red on a date when booked hours exceed available hours. Blocks carry no
hours and still show a red conflict when they overlap time off or a closure.

![The two-week schedule at 0% utilisation with an Internal block spanning Bruce Wayne's three-day holiday and the overlapping cells marked red](../screenshots/flows/schedule_block_timeoff_conflict.jpg)
