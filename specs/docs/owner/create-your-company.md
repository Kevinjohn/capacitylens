---
title: Access your company
description: Create your sign-in, name your company in the browser and open its schedule.
prev: false
next: false
---

<span id="prerequisites"></span>
<span id="steps"></span>
<span id="what-s-next"></span>

# Access your company

Your installer gives you a private, one-time setup link. Opening it previews the invitation.
Accept it to create your sign-in, then create the company to become its Owner.

## Sign in for the first time

![Accept invite page showing Company setup as the role, with Name, Password and Accept invitation](../screenshots/flows/owner_first_signin_setup.jpg)

1. Open the setup link. **Accept invite** shows **Company setup** as the role.
2. Enter your **Name** and choose a **Password**. Your email is the address the installer used.
3. Select **Accept invitation**.

The link works once and expires after seven days. If you already accepted or the result is unclear,
try signing in with the password you chose. If the link expired before you accepted, ask the installer
for a new one.

## Set up your company

![Set up your company screen with Company name, Language, Week starts on, Time zone and Create company](../screenshots/flows/company_first_run_setup.jpg)

Enter **Company name**, choose the company's **Language**, choose whether the week starts on Monday or Sunday, and choose the company's
time zone. Changing **Language** updates the setup screen straight away, and the Owner can change the company's **Language** later in **Settings → Data and support → Company details** after confirming their password. The reminder below **Time zone** applies to **Week starts on** and **Time zone**: check them before you select **Create company** because you can’t change them in Settings later. A
[full company import](/using/settings#beta-import-contract) replaces them with the values in the file. The form starts with the installation's default language (`CAPACITYLENS_DEFAULT_LANGUAGE`, `en` by default), Monday and `Etc/GMT` selected. Your company opens on
Schedule, with you as Owner. The service keeps running throughout setup. If a save fails, the values
stay in the form and the error explains what to do before trying again.

The company name may contain up to 100 Unicode code points and must not include unsupported
characters. Invalid input is rejected; the browser does not silently truncate the name.

The company starts with day-based scheduling and the first five days of the selected week as working
days. A Monday start gives Monday–Friday. A Sunday start gives Sunday–Thursday. Company name and
calendar choices are submitted together with the Owner, defaults and built-in Internal client in one
setup operation. No example scheduling records are added.
Setup is available only when your identity is the only sign-in and no company or membership exists.
The server blocks open sign-up until your company exists, so another sign-up cannot interrupt this
first-run setup. If several identities already exist, ask whoever manages hosting to resolve
access. Setup cannot create a second company or replace an Owner.
The temporary [demo](/getting-started/try-the-demo) opens a fictional demo company on a disposable local server. Restarting the demo resets its data.

Next: [Appoint an Admin](/owner/appoint-an-admin) — hand the day-to-day running to someone else.
