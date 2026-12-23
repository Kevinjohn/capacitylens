---
title: Schedule and change work
description: Book a person's time against an activity, then move, resize, edit or remove the booking, with every booking option explained.
prev: false
next: false
---

# Schedule and change work

Book a person's time against an activity on [Schedule](/using/read-the-schedule), then move,
change or remove it. Only an Editor, Admin or Owner can book or change work.

## Book work

<span id="prerequisites"></span>
<span id="steps"></span>

You need the person in **Resources** and an activity to book. [Clients and projects](/using/projects)
and [Activities](/using/activities) cover setting those up.

![Schedule with the Add allocation plus button on Bruce Wayne's row focused](../screenshots/flows/using_schedule_work_1.png)

1. Open **Schedule** in **Work** mode. Select **+** on the person's row to seed one date at the left edge of the view. Or drag across empty cells on their row to choose a range. **Hours** and external-party forms use the literal start and end dates. For tracked resources in **Days** or **Blocks**, the form sets **Days over** from the working days in the range, so the displayed end can come before a non-working day where you released.
2. Choose **Project**, then **Activity**.
3. Check the dates, amount and status, then select **Save**. The booking appears on the person's
   row.

![New allocation form with Project, Activity, dates, amount and Status](../screenshots/flows/using_schedule_work_2.png)

## Change or remove a booking

<span id="change-or-remove-scheduled-work"></span>
<span id="edit-move-and-remove-allocations"></span>

![Schedule with Bruce Wayne's booking focused](../screenshots/flows/using_change_work_1.png)

### Move or reassign a booking

Drag the middle of the bar along the row to move it, or onto another person's row to reassign it.

A drop straight onto another row proposes the original start date. Drag diagonally to change it. The gesture carries the measured working-day span to the destination’s calendar, so its end can change. Two working days from Thursday through the following Tuesday, for someone who works neither Fridays nor Mondays, become Thursday and Friday for a Monday-to-Friday colleague. The preview can stay on the original row if the destination fails the working-day check.

An in-place reassignment can be refused if the new assignee does not work that day. **Ignore working days** allows reassignment to a non-working start, but time off, closures and personal availability bounds still apply.

### Change the date span

Drag the left or right edge of the bar. The dragged edge clamps at the other edge. If the new placement schedules work outside the assignee’s availability dates, the app refuses the resize.

After release, an eligible change moves immediately to its dropped placement and is shown as a faded bar while it saves. You can drag or resize another booking straight away without waiting for the previous save to finish; queued changes save in order and stay in place without snapping back. A refusal restores the confirmed placement. If another edit changed the schedule first, live sync updates the grid automatically. See [Recover from a planning error](/using/read-the-schedule#recover-from-a-planning-error).

### Edit, duplicate or delete a booking

![Edit allocation with Hours / day, Delete and Duplicate on the left and Cancel and Save on the right](../screenshots/flows/using_change_work_2.png)

Select the bar to open **Edit allocation**. Change the assignee, project, activity, dates, amount,
status, task or note, then select **Save**. Select **Duplicate** to copy the booking, or **Delete**
to remove it. Repeat occurrences can’t be duplicated. On a phone, scroll through the fields while
**Cancel** and **Save** stay visible above the separate **Delete** and **Duplicate** actions.

If the booking has changed or disappeared since you opened the form, reopen it and check the
latest schedule before applying your changes. A change to another booking does not by itself
block the save.

Select **Undo** in the toolbar, or press **Ctrl+Z** (**⌘Z** on macOS), if you change or remove the wrong booking. The browser keeps up to 10 recent schedule and time-off changes for the current session; switching companies or reloading the page clears the undo stack, as does a teammate’s change or archiving a person, project or activity. Press **Ctrl+Shift+Z** (**⌘⇧Z** on macOS) or select **Redo** to re-apply an undone change. Each step happens completely or not at all: if a teammate has changed any booking it touches, nothing changes. A message confirms each Undo or Redo.

### If a project is archived

Archiving a project hides the bookings attributed to it, including All-projects work. Restoring the project brings back only bookings whose own status and related records allow them to appear.
[Archive or restore a client or project](/using/projects#archive-or-restore-a-client-or-project)
explains who can do each.

## Fill in the booking form

<span id="create-an-allocation"></span>

![The New allocation form with Hours / day set to 8 h - full day, Weekly repeat details and the remaining controls aligned beneath](../screenshots/flows/allocation_form.png)

### Choose the project and activity

Choose **Internal**, **No specific project** or a real project:

- **Internal** offers only internal activities.
- **No specific project** offers only [All-projects activities](/reference/glossary#all-projects)
  and leaves the booking unattributed.
- A real project offers the shared **All projects** activities first, then that project's
  **Project-specific** ones.

![The allocation Project picker with Internal and No specific project before the available client projects](../screenshots/flows/allocation_project_scopes.png)

For a real project, the **Activity** picker lists **All projects** and **Project-specific**
activities separately.

![The allocation Activity picker with separate All projects and Project-specific groups](../screenshots/flows/allocation_activity_scopes.png)

An All-projects activity booked under an active project, with an active client, counts towards
that project. The bar takes the project's label, colour and filters. Choosing **No specific
project** when editing removes that attribution. Existing unattributed bookings stay unattributed
until you change them.

If the activity doesn't exist, create it on **Activities**. If your company has turned on
[inline activity creation](/using/settings#inline-activity-creation), add it from the form; under
a real project it becomes project-specific.

### Set the status, task and note

Status is **Confirmed**, **Tentative** or **Completed**. Notes are one line. When the
[task field](/using/settings#allocation-task-field) is on, the form also has an optional one-line
**Task**.

### Book work you might not win

Set **Status** to **Tentative** for work you haven't won yet. Its bar gets a dashed border and a
light diagonal hatch. Turning off the **Tentative** pill in the filter row hides it from the grid.

Tentative work counts towards utilisation, red over-capacity days and the red 14-day warning on
Schedule, even while the pill hides it. On [Overview](/using/overview#filter-the-table), turn off
**Tentative** to count confirmed bookings only.

When the work is won, open the booking and change **Status** to **Confirmed**. If it is lost,
delete the booking.

### Enter the amount

<span id="how-allocation-granularity-works"></span>

A booking is a date range plus how much of each day it takes. Your company's
[allocation units](/using/settings#allocation-units) decide how you enter it:

- **Hours**: start date, end date and hours per day. **Hours / day** offers **1 h**, **2 h - quarter
  day**, **4 h - half day** or **8 h - full day**. An existing booking with another value keeps
  showing that exact value until you choose an option.
- **Days**, the default for a new company: how many days of work, spread over how many days.
  CapacityLens works out the hours per day. **Days of work** can be a positive fraction; the
  half-day steps are only suggestions. The amount spread across **Days over** can't exceed 24
  hours per day.
- **Blocks**: a span of days with no hours, which doesn't count towards utilisation.

When the form shows both dates, you can enter **End** first. It only changes automatically if
you move **Start** past it, in which case both dates match.

Changing the units doesn't rewrite existing bookings. CapacityLens plans capacity; it is not a
timesheet. [What is CapacityLens?](/getting-started/what-is-capacitylens) explains why.

### Book on non-working days

Leave **Ignore working days** cleared to book only the days in both the
[company-wide working days](/using/settings#company-wide-working-days) and the person's own
pattern. Select it to use every calendar day in the span, including non-working weekdays.

A new booking, including a duplicate, must start on a working day. Reassignments also check the new assignee’s working week unless **Ignore working days** is on. New work and reassignments for tracked resources must start clear of personal time off and company closures. Same-row edits and later occurrences in a repeat series skip those start checks, and so does **Undo**: it returns a booking to where it was.

When placing or moving work, each scheduled day must fall within the person's [availability dates](/using/resources#set-availability-dates), including when **Ignore working days** is on. Existing work stays visible if those bounds later change, and you can still edit details that leave the placement unchanged.

![The New allocation form showing a rejected non-working-day start date and the message that new allocations must begin on a company and personal working day](../screenshots/flows/allocation_non_working_day_rejected.png)

External-party forms use literal **Start** and **End** fields. The company working week still applies to placement and gesture calculations where a working pattern is required.

### Repeat a booking

Under **Repeat**, choose **Weekly**, **Every 2 weeks**, **Every 3 weeks**, **Every 4 weeks** or
**Monthly**, then set **Repeat until**. The date can't be before today or the start, must allow at
least one repeat, and can be at most six calendar months after the start. An occurrence that
starts on or before it may finish after it. The form shows how many bookings it creates and the
last start date. Leave **Doesn’t repeat** for a single booking.

Saving creates the whole series, and one **Undo** removes it. After that, each occurrence is
edited on its own. Deleting one lets you remove only that occurrence or it and every later one.
With an All-projects activity, every occurrence keeps the chosen project.

Next: [Time off](/using/time-off) — record time off.
