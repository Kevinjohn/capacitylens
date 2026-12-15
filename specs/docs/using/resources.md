---
title: Resources
description: Recognise the people, placeholders and external parties available for scheduling, then add, edit, link and archive them.
prev: false
next: false
---

# Resources

Add and maintain everyone who can be booked on [Schedule](/using/read-the-schedule): your people,
plus any placeholders and external parties. Only an Editor, Admin or Owner can change them.

![Resources showing people, roles and disciplines with favourite, edit and archive actions](../screenshots/flows/using_resources_1.png)

Open **Resources** to see each person with their role and discipline where supplied. To see
someone's work, open their [work list on Schedule](/using/read-the-schedule#your-work-list).

A person on Resources is a schedulable record and has no sign-in. A [member](/reference/glossary#member)
is a sign-in with access to the company; inviting a member adds no Resources row. A
[link](#link-a-person-to-a-member) connects the two records without changing either one's role.

## Add a person

![The Add resource form with optional Start date and End date fields separated from a seven-day working-pattern grid](../screenshots/flows/resource_form.png)

1. Open **Resources** and select **Add resource**.
2. Enter a **Name**. Everything else is optional.
3. Add a **Job title** if useful, such as "Senior Designer".
4. Choose a **Discipline**: the group they appear under on Schedule, which also sets their colour.
   It shows only while the company uses [disciplines](/using/disciplines).
5. Choose an **Engagement**: **Studio** for the core team or **Supplementary** for additional
   capacity. It only changes which section they appear in, not their discipline, role, working
   days or utilisation.
6. Set **Working days**: **Full day** (eight hours), **Half day** (four) or **Not working** for
   each day from Monday to Sunday.
7. Select **Save**. The new row appears on Schedule straight away.

![The Add resource form with the always-visible Engagement choices and Supplementary selected](../screenshots/flows/resource_engagement_choice.png)

Working days drive utilisation. Only days in both this pattern and the
[company-wide working days](/using/settings#company-wide-working-days) count, so a wrong pattern
makes the [overwork indicators](/using/read-the-schedule#reading-overwork) wrong for that person.

If the server rejects the change, the form stays open with the error so you can correct it.

[Add people to the schedule](/admin/add-people) is the Admin's route through this.

## Edit a person

Select the edit icon in the person's row, change any field and save. If someone goes part-time,
set the relevant days to **Half day** or **Not working**. Existing bookings aren't rewritten, but
utilisation reflects the new pattern from then on.

![The Edit resource form with Wednesday set to Half day in a person's seven-row working pattern](../screenshots/flows/resource_half_day.png)

Profile pictures come from each person's own sign-in, not this form; initials are the fallback.

## Set availability dates

Studio and Supplementary people can have an optional **Start date** (first day they can work) and
**End date** (last day). Both are inclusive; leave either blank for no limit, or use the same date
in both for one day. Moving **Start date** past an existing **End date** brings the end forward
to match. A blank or later end stays as it is. If you enter an invalid date or set the end before
the start, the form stays open so you can correct it.

If you save a new person with an **End date** before the company's **Today**, or change a saved
End date to one before Today, confirm that choice in **End date in the past**. Choose **Yes** to
continue saving or **No** to return to the form with the draft intact. Keeping an already-past
End date unchanged while editing another field does not ask again.

Capacity is zero outside the range. Existing bookings there stay visible and still count, so
narrowing the range doesn't delete or move anything. You can still edit the person's details, but
creating, moving, resizing, reassigning or repeating work onto a working day outside the range is
blocked. **Ignore working days** doesn't bypass these dates: extend the range first.

Placeholders and external parties don't have these fields.

## Link a person to a member

Only an Owner or Admin can link a sign-in to a person.

1. After the person joins and receives access, open **Team & access**.
2. Select the link icon in their active member row to open **Link to Resource**.
3. Choose an available person. The choice saves immediately.

Choose another person to change it, or select **Remove link to resource**. Each member links to
one person and each person to one member. A link doesn't grant access or create schedule data.

Only active members and active people can be newly linked. A link to an inactive member or person
can still be removed. To move a person's link to another member, remove the old link first.

For invitations and approval, see [Invite teammates](/admin/invite-teammates).

## Find people quickly

Once anyone is **Supplementary**, Resources splits people into **Studio** and **Supplementary**
sections, followed by Placeholders and External. A team with only Studio people sees one People
list. Archived people and external parties don't trigger the split. Each section is alphabetical.

When there are several groups, select a group above the roster to see just its people or
resources. **All** brings the groups back together. Each group keeps its search and page.
Use Back and Forward to revisit earlier selections.

**Archived** lists scheduling records you can restore. To restore a suspended sign-in,
open **Team & access → Members → Suspended** instead.

Each section, and each archived group, shows 25 rows at a time, with page controls below a longer
one. Above 10 rows a section gets its own search field. It matches the name, job title and
discipline shown on the row, or the name alone in an archived group.

![Supplementary people, Placeholders and External groups with their own actions](../screenshots/flows/resources_engagement_groups.jpg)

Select the star in a person's or external party's row to make them a company favourite. The star
fills yellow and the row moves to the top of its section. Schedule keeps Studio before
Supplementary within each discipline, favourites first. Favourites are shared, so everyone sees
the same order. Placeholders can't be favourited.

## Add a placeholder

<span id="placeholders"></span>

A [placeholder](/reference/glossary#placeholder) holds work for a role you haven't filled or assigned yet,
such as "a Design Lead". Use one when someone on your own team will do the work, even if you
haven't named them yet.

Placeholders are off by default; an Editor, Admin or Owner turns on **Show placeholders** under
**Company features** in [Settings](/using/settings#placeholders-and-external-resources).
Then select **Add placeholder** in the **Placeholders** section.

Canceling Add keeps the selected Resources group. After adding someone or changing their engagement from a selected group, Resources
shows their destination group. Starting from **All** keeps **All** selected.

The name is optional (it shows by its role instead), but a placeholder must be bound to a project.
Placeholders carry a "placeholder" badge and hatched styling on Schedule. They have no personal
working pattern, so they follow the company's working days.

## Add an external party

An [external party](/reference/glossary#external-party) is an outside company you hand work to, such as a print
shop or an overflow studio. Use one when the work is leaving your team. External parties appear on
Schedule so you can see the handoff, but carry no hours and never count towards capacity or
utilisation. Their bookings use their literal start and end dates.

External parties are off by default; turn on **Show external resources** in the same Settings
section. Then, under **External**, select **Add external party**, enter the **Company** and an
optional **Descriptor** such as "Print", and save.

![External partners with search, favourites and Add external party](../screenshots/flows/resources_external.jpg)

Turning placeholders or external parties off hides their sections, rows and assignee entries
without deleting anything. Turn the switch back on to restore them.

## Archive someone who leaves

Select the archive box icon in the person's row and confirm **Archive resource?** Archiving hides them
from Schedule and the assignee picker but keeps their past bookings.

Select **Archived** at the top of **Resources**, then select **Restore** on the resource.
If several groups have archived records, choose one group to narrow the list or **All** to
see them together.

Editors see the identity details needed to choose a record. Owners and Admins also see job titles.
When the final archived resource is restored, the page returns to **Active**.

![Archived Studio and Archived Supplementary with Restore and Anonymise actions](../screenshots/flows/resources_archive.png)
Select **Restore** to make the resource active. It and its eligible bookings and time off appear
where the resource kind and dependencies are visible. An Owner or Admin can select
**Anonymise** on an archived resource to replace its name and role with anonymous labels, remove
its avatar and clear notes from its bookings and time off. The resource and its planning links
remain; anonymisation can't be undone.

Next: [Schedule and change work](/using/schedule-work) — book the person.
