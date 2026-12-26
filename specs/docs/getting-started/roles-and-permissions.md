---
title: Roles and permissions
description: What each of the four roles can see and do, and why a sign-in, a company membership and a place on the schedule are separate.
---

Choose a role for someone, or find out why a control is missing. Roles are nested: **Viewer < Editor < [Admin](/reference/glossary#admin) < [Owner](/reference/glossary#owner)**. The
server enforces them; hiding a control in the interface is not the only protection.

Some pages also depend on company settings. [Overview access](/using/overview#control-access), for
example, defaults to Owners and Admins. People without access don't see the link and cannot open
the page directly.

## Compare the roles

| Permission                                            |   Viewer   |   Editor   |   Admin    |   Owner    |
| ----------------------------------------------------- | :--------: | :--------: | :--------: | :--------: |
| See the schedule                                      |    Yes     |    Yes     |    Yes     |    Yes     |
| Create and edit scheduling data                       |     —      |    Yes     |    Yes     |    Yes     |
| Change ordinary company settings                      |     —      |    Yes     |    Yes     |    Yes     |
| See time-off notes                                    |     —      |     —      |    Yes     |    Yes     |
| See private client/project real names                 |     —      |     —      |     —      |    Yes     |
| List members and manage invites                       |     —      |     —      |    Yes     |    Yes     |
| Suspend or restore a member                           |     —      |     —      |    Yes     |    Yes     |
| Export the schedule                                   | Code names | Code names | Code names | Real names |
| Add records with Import CSV                           |     —      |    Yes     |    Yes     |    Yes     |
| Replace the schedule with Import JSON                 |     —      |     —      |     —      |    Yes     |
| Change company language; anonymise; transfer ownership |     —      |     —      |     —      |    Yes     |

Each company has exactly one Owner. Nobody becomes Owner through an invitation or a role change, only
through [an ownership transfer](#hand-the-company-to-someone-else). An Admin can invite, suspend
or change the role of any other member except the Owner. Nobody, not even the Owner, can suspend or
change the role of the Owner or themselves.

**Team & access** lists members by role, Owner first. Suspended members move to the separate
**Suspended** list in the **Members** tab.
[Account](/using/account#your-access) shows your role and the permissions it grants.
[Change a member's role or schedule row](/admin/invite-teammates#managing-someone-who-already-joined)
covers each action. If a company has no Owner at all, follow
[the guidance for a company with no Owner](/self-hosting/incidents#a-company-has-no-owner).

## Tell sign-ins, members and people apart

Three separate things can look like a [person](/reference/glossary#person) in the interface:

- A **sign-in identity**: the email and password someone uses to reach CapacityLens. A production
  installation contains one company; the disposable demo has one fictional company and a development sign-in.
- A **member**: that identity's role in the installation's company, created by
  [inviting them](/admin/invite-teammates).
- A **person** on the schedule: a row that can receive bookings and time off.

Adding a person doesn't give them a sign-in, and inviting a member doesn't put them on the
schedule. Freelancers and contractors can be scheduled without ever getting a sign-in.

## Hand the company to someone else

Only the Owner can transfer ownership. Choose an active Admin and confirm **Transfer
ownership**. The selected Admin becomes Owner and you become Admin immediately; they do not need to
agree separately. See [Transfer ownership](/owner/responsibilities#transfer-ownership).

## Take a role-based tour

![Viewer tour highlighting the Schedule grid with progress 1 of 2](../screenshots/flows/tour_viewer.png)

Anyone can start the tour for their role from **Help** in the left menu. It stays available after
the first booking or after an Owner or Admin dismisses the checklist. Owners, Admins and Editors
can also select **Show me around** in **Getting started** while the checklist is visible.
Viewers can start the tour from **Help**. The tour opens Schedule first and includes the guidance
for lower roles.

| Role   | Stops                                                         |
| ------ | ------------------------------------------------------------- |
| Owner  | Eight                                                         |
| Admin  | Seven                                                         |
| Editor | Five, ending with the two Viewer stops                        |
| Viewer | Two, read-only                                                |

The Admin tour includes a stop about example data, including in the disposable demo.
The tour is unavailable while permissions are being checked or can't be confirmed.

## View the company as a member

An Owner or Admin can see what another active member sees without changing their role. In **Team &
access**, select the eye button on the member's row and confirm. A red bar reading **Viewing as
_name_** stays visible throughout.

You can read the company using that member's role and redactions, but you cannot change data. The
server refuses every write and every company, membership, or authentication route while this view is
active, except **End now** and sign out. Each company request still checks both your access and the
member’s access. You can view only members whose role ranks at or below yours, so an Admin cannot
view as the Owner. If the member is promoted above you during the view, it ends for that company.

The banner shows the deadline: a view lasts 15 minutes. Select **End now** to return to your own
view sooner. The view applies to all your signed-in sessions; another tab updates when you return
to it or make a request. Switching company ends the view for all sessions before changing company.
Signing out ends that session only; your other sessions keep the view until it ends or expires.

If a view changes while you are working, the app reloads the correct view before allowing changes.
An interrupted action is never submitted automatically: when the page says it is out of date,
refresh it, check the restored screen and try again.
The server records starts, ends, expiry and invalidation.

## Check what exports contain

An export hides the same things as the screen. Only an Owner's export holds real names:

| What the export contains     | Viewer / Editor | Admin      | Owner      |
| ---------------------------- | --------------- | ---------- | ---------- |
| Archived and deleted rows    | Left out        | Included   | Included   |
| Private client/project names | Code names      | Code names | Real names |

<span id="what-s-next"></span>

Next: [Invite teammates](/admin/invite-teammates) — give someone the role you chose.
