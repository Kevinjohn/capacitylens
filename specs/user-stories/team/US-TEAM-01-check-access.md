# US-TEAM-01 — Check company access

As a company member, I want to see my role and its permissions so that I understand what I can do.

**Status:** Current
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Account → Your access; Team & access
**Documentation:** [Account](../../docs/using/account.md#your-access) · [Team & access](../../docs/using/team-access.md)
**Source:** [TeamAccessView.tsx](../../../apps/frontend/src/components/team/TeamAccessView.tsx); [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx); [CurrentAccessSection.tsx](../../../apps/frontend/src/components/account/CurrentAccessSection.tsx)

## Acceptance criteria

- **Your access** and its permission summary live in **Account**. Owner and Admin can also see their role on their own **You** row in **Members**. The left menu has no company name or role label.
- Owners and Admins with management access can open member management. Other roles see who manages invitations and access. During **View as member**, the section shows the viewed role with the read-only grant and the management controls stay closed.
- Email confirmation, admission and joining can stop entry before the app opens. If the app opens without an active company, Team & access stays behind the company-recovery screen.
- Owners and Admins start on **Members** with **Invitations** and **Waiting for approval** alongside it. Only the Owner sees the **Transfer ownership** tab. Choosing a section switches content in place without changing the page URL. The **Active** and **Suspended** member controls mark the selected list with an underline and a tinted background.

## User flow

```mermaid
flowchart TD
  account["Open Account"] --> role["Review Your access role and summary"]
  role -->|Want details| expand["Select See all permissions"]
  expand --> permissions["Review allowed and unavailable capabilities"]
  permissions --> hide["Select Hide all permissions"]
  hide --> role
  role -->|Need a change| ask["Ask the company's Owner or Admin"]
  team["Open Team & access"] -->|Member management available| tabs["Review Members, Invitations or Waiting for approval"]
  tabs -->|Owner only| ownership["Open Transfer ownership"]
  tabs -->|Owner or Admin member list| self["Find the You row and review its role"]
  team -->|Management unavailable or View as member| restricted["Read who manages access; management controls remain closed"]
  limited["Pre-app access gate"] --> step["Read the next access step"]
  missing["App opens without an active company"] --> recovery["Read the company-recovery message"]
```

## Code flow

```mermaid
flowchart TD
  account["AccountView mounts CurrentAccessSection"] --> context["PermissionProvider supplies permission status, effective role and grant"]
  context -->|Checking or unavailable| pending["Show access summary state; defer permission list"]
  context -->|Resolved| section["CurrentAccessSection renders effective role and summary"]
  section -->|View as member| readonly["Use projected target role and read-only summary"]
  section -->|See all permissions| list["PermissionList maps grant capabilities to status icons and accessible text"]
  list -->|Hide all permissions| section
  route["TeamAccessView checks effective management permissions"] -->|members:manage| management["Render Members and available management tabs"]
  management -->|invitation-management permission| invitations["Offer Invitations tab"]
  management -->|Owner/Admin outside View as member| approvals["Offer Waiting for approval"]
  management -->|Owner with ownership:transfer| transfer["Offer Transfer ownership"]
  management -->|Member directory| directory["MembersSection marks the caller's row as You and shows its role"]
  route -->|No management permission| summary["Render who manages access; do not mount member-management reads"]
```

**Code references:** [TeamAccessView.tsx](../../../apps/frontend/src/components/team/TeamAccessView.tsx#L105) · [ManagementPanels](../../../apps/frontend/src/components/team/TeamAccessView.tsx#L41) · [CurrentAccessSection.tsx](../../../apps/frontend/src/components/account/CurrentAccessSection.tsx#L53) · [PermissionProvider.tsx](../../../apps/frontend/src/auth/PermissionProvider.tsx#L33) · [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx#L64) · [AppEntryGate.tsx](../../../apps/frontend/src/components/AppEntryGate.tsx#L24)
