---
title: Settings
description: Adjust your own display preferences, then find the company-wide switches and data controls on the same page.
prev: false
next: false
---

Choose how the schedule looks in your browser, and set the planning rules your whole company
shares.

![Settings with tabs for Company setup, Scheduling features, My display and Data and support](../screenshots/flows/using_settings_1.png)

Open **Settings** near the bottom of the left menu. The tabs at the top select one of four
panels at a time, with the current panel marked by a clear underline and background. **My display**
affects only this browser. The other panels describe company settings and actions available to your
role. Use Back and Forward to revisit a panel. Each row's question-mark button, **About &lt;section&gt;**,
opens a fuller explanation.

| Group               | Who it affects and who can change it                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| My display          | Only you, in this browser. Everyone can change it.                                                                     |
| Company setup       | Everyone. Editors and above change units, working days and date format; only Owners and Admins change Overview access. |
| Scheduling features | Everyone. Editors and above change the **Company features** switches. A Viewer sees them disabled.                     |
| Data and support    | Example data, import and export, resource anonymisation and company details. Actions depend on your role. |

[Choose company settings](/admin/company-settings) walks through each company choice for the people
managing the plan.

## My display

![My display with weekend, label, utilisation and theme preferences](../screenshots/flows/personal_settings.png)

These preferences are saved in this browser. They don't change a teammate's display or travel
with an export.

- **Schedule on this device:** **Minimise weekends** narrows Saturday and Sunday so the working
  week gets more room. Weekend work still appears.
- **Allocation labels on this device:** show the client and project name ahead of the activity
  name on bars.
- **Utilisation figures on this device:** choose total, per-discipline and personal figures.
- **Appearance on this device:** **Light**, **Dark** or **Match system**.

## Company setup

These settings affect everyone in the company.

### Allocation units

Choose whether bookings are entered as **Hours**, **Days** or **Blocks**. New companies start with
Days. [Enter the amount](/using/schedule-work#how-allocation-granularity-works) explains each.

### Company-wide working days

Select the days your company works. New companies start with the first five days of the week. At
least one day must stay selected: the last one is disabled until you select another.

![Company-wide working days in Settings with Monday as the only selected day and an explanation that at least one working day must remain](../screenshots/flows/settings_working_days_guard.png)

Each person works only the days selected here **and** in their own working pattern. If the company
works Monday to Friday and Bruce Wayne works Monday, Wednesday and Friday, his capacity uses
Monday, Wednesday and Friday.

Other days hold no capacity. Bookings skip them and they don't count towards utilisation. You
can't start new work on them: the hover **+** doesn't appear, and new bookings or duplicates
must start on a working day. Reassignment may start on a non-working day when the booking has
**Ignore working days** enabled; availability limits still apply. A booking drawn from a working
day may still cross non-working days.
[Book on non-working days](/using/schedule-work#book-on-non-working-days) explains **Ignore
working days**.

Changing the selection recalculates capacity, utilisation and conflicts straight away. Booking
dates never move, but work on days that are no longer working days stops counting unless the
booking ignores working days.

### Date format

Choose how planning dates read for everyone: **9 Sep**, **9th Sep**, **Sep 9** or **Sep 9th**.
It applies to dates and ranges across the app, including Schedule and Time off, and takes effect
without a reload. Saved company setting changes take effect immediately for everyone in the company.

- Compact weekday dates on Time off always keep the ordinal: with **9 Sep**, a Wednesday reads
  **Wed 9th Sep**.
- A range crossing a year shows the year at both ends, except in Overview's narrow week headings.
- The date format is in the beta JSON from **Import and export**. Importing a full document
  replaces the destination company's date format along with its other supported settings.

Times tied to an event, such as session and invitation expiry and ownership-transfer deadlines,
use your browser's language and time zone instead.

### Overview access

Choose who can open Overview: **Admins**, **Admins & Editors** or **Everyone**. By default only
Owners and Admins can open it. Only an Owner or Admin can change it.
[Control who opens Overview](/using/overview#control-access) explains the effect.

## Scheduling features

The **Company features** section holds the company-wide switches. New production companies start with **Use disciplines** off;
the others start off. Turning a switch off hides the feature without deleting data, and turning
it back on restores it.

Internal projects and activities always show, in neutral grey, so they have no switch.

<!-- Compatibility anchor for existing links to resourcing options. -->

<span id="additional-resourcing-options"></span>

### Disciplines

**Use disciplines** groups people by [discipline](/reference/glossary#discipline), such as Design or
Development. Create disciplines and their colours on the [Disciplines](/using/disciplines) page.

### Placeholders and external resources

Two independent switches. **Show placeholders** adds placeholders: unfilled roles or tentative
people for planning future capacity. **Show external resources** adds outside companies, such as a
print shop or a partner studio, for work leaving your team; they carry no capacity.
[Resources](/using/resources#placeholders) explains both.

### Inline activity creation

New activities normally start on the **Activities** page, so the team reuses consistent names.
Turn on **Inline activity creation** to add **Add activity** controls to the booking form for
everyone who can edit bookings. Turning it off hides only those controls.

### Task field

<span id="allocation-task-field"></span>

Turn on **Show task field in schedule** to add an optional one-line **Task** to the booking form.
Task text appears above Notes in schedule details and the person's work list. Turning it off hides
tasks without deleting them.

## Data and support

What you can do here depends on your role. Archived items are restored from their own
Resources, Clients, Projects or Activities page, not from Settings.

### Connection errors

CapacityLens needs a server connection to read and save the company schedule. If a request fails,
follow any recovery instruction shown after reconnecting. A visible edit is not proof that it
was saved. If the reply to a schedule change is lost, the schedule reloads what the server has and
asks you to check that your change is there before trying again. Undo and Redo start again from
that point. The app never replaces a failed read with a browser snapshot or queues changes for later.

### Example data

Owners and Admins can select **Add example data** when the company has no resources, projects,
bookings or clients other than the built-in Internal client. Archived records count too. The server
checks again before adding examples. You can also start from
**Explore with example data** in the Getting started checklist. Both paths show a confirmation.
Select **No** to keep the company empty, or select **Add example data** to add two
people, a client, a project and bookings across this week and next, on the company's working days.
You can edit these records alongside your own work.

<!-- Compatibility anchor for existing links to import and export. -->

<span id="everything-else-on-the-page"></span>

### Import and export

**Export JSON** downloads the current company's scheduling records. **Import CSV / Excel** (Editors,
Admins and Owners) adds people, clients or projects from a UTF-8 CSV or Excel (`.xlsx`) file without
replacing existing data. **Import JSON** replaces those records and the company settings after you
confirm; in signed-in server deployments, only an Owner can import JSON.

#### Additive CSV and Excel import

Select **Import CSV / Excel** to choose **People**, **Clients** or **Projects**, review the inline
**Columns & format guide**, optionally download a starter CSV template and upload either an Excel
workbook (`.xlsx`, first sheet) or a comma-separated UTF-8 `.csv` file (up to 512 KiB and 500 data
rows). Legacy `.xls` files, password-protected workbooks and files that are not UTF-8 text are
refused before anything is written. A password-protected workbook is reported as a legacy `.xls`
file: remove its password and save it again. Valid `.csv` and `.xlsx` files run a stateless
server-side dry-run preview first:

- **People** accepts `name` (required) plus optional `job_title`, `employment_type`, `engagement`,
  `working_days`, `discipline` and `colour` (common header aliases such as `Full Name`, `Role`,
  `Team` and `Color` are recognised, and extra columns are ignored).
- **Clients** accepts `name` (required) and optional `colour`.
- **Projects** accepts `name` and `client` (both required, matching an active client or `Internal`)
  plus optional `colour`.

In a CSV file, put double quotes around any value that contains a comma. The file is refused if any
row has more columns than the header, even empty ones, so remove extra commas at the end of a row.
An Excel file is refused only if a cell beyond the header has a value. Blank rows are ignored, but
a file with no rows below the header is refused.

List `working_days` as days (`Mon;Tue;Wed` or `1;2;3`), not as a number of days per week. If you are
not an Owner, use a private client's code name.

Names of people, clients, projects and disciplines need at least two letters or numbers, as they do
in the forms. If two active clients or two disciplines share the name in a row, rename one of them
first: CapacityLens does not guess which one you mean.

Existing records are skipped rather than overwritten. Rows with spreadsheet formula prefixes
(`=`, `+`, `-` and `@`) or invalid fields are sorted to the top of the preview (with an **Errors
only** filter) and committing is blocked until all row errors are fixed. Imports apply atomically
against the previewed company revision; if the company changes before you confirm, preview the file
again.

#### Full JSON import

The file must be a full `capacitylens-beta` version `2` export. It includes the company and its
planning records, with their IDs and supported settings. It excludes members, sign-in details and
browser preferences. A redacted export can be inspected but cannot replace company data. Invalid
fields and missing links are refused rather than repaired.

Choose a file to have the server preview it without changing anything; a refused file shows the
reason. The same dialog shows the company, the record count and what the replacement removes;
select **Replace data**. In a signed-in installation, confirm this exact
import with your password. A recent sign-in alone is not enough. The confirmation is bound to this
file and company. Cancel leaves the company unchanged. If the company changed since the preview,
preview again before retrying. If the schedule cannot refresh after the import, select **Reload**.
If Settings closes before you can reload, the page reloads automatically.

### Beta import contract

**Import JSON** replaces the selected company's scheduling records and supported settings
atomically. It keeps scheduling IDs in the file and existing member-to-person links, which means
every linked person must still be present. Another company's data stays in place. An import cannot be undone. Export
before replacing data if you may need the current version. The disposable demo uses the same server validation and password proof; restarting its command restores the demo data.

A full beta export also restores into a fresh installation. Create its Owner and company first,
then import the unchanged file while signed in as that Owner. The company ID and every row's
company scope bind to the selected destination; scheduling IDs and relationships stay unchanged.
The imported company name and settings replace the setup values. Destination members and sign-in
records remain in place; invite other people again and link members to imported people as needed.
A file whose scheduling IDs are already used by another company on the same installation is
refused before anything changes.
See [Install without Docker](/self-hosting/install-without-docker) for the fresh setup steps.

### Anonymise all people

An Owner can select **Anonymise all people** to remove personal details and dependent booking and
time-off notes across the company, including placeholders and external people. Clients, projects
and activities stay unchanged. The company,
its members and planning links remain. This cannot be undone. A signed-in Owner confirms the exact
action with their password. When it finishes, the dialog says all people have been anonymised;
select **Reload** to see the updated schedule. If the outcome is uncertain, select **Reload** to
check the current data. Leaving Settings reloads the page even if you dismissed the warning.
The disposable demo requires the same password confirmation. Restarting its command resets the demo data.

### Company details

Editors and higher can rename the company here; Viewers see the name read-only. The Owner can
change the company's **Language** here after confirming their password; other roles see it
read-only. Week start sets where each week begins. Time zone decides which date counts as "today".
You choose both at setup and view them here. A [full company import](#beta-import-contract)
replaces them with the values in the file.

Owners and Admins can copy build details and a support report from
[Diagnostics](/admin/diagnostics).

![Data and support with company details, Import and export and Anonymise all people](../screenshots/flows/settings_account_disclosures.png)

## Change your sign-in or password

<span id="your-personal-account"></span>

Your signed-in identity, password controls and **Sign out** are on the
[Account](/using/account) page at the bottom of the left menu, not in Settings.

## If a company won't load

If no company is open and the company directory fails to load or shows no active membership, the
app shows **No company access** with your email and the reason. Select **Check again** to retry,
or **Sign out**. If the company is selected and its planning data fails to load, the app shows a planning
error in the shell.
