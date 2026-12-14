# US-TEAM-01 — Check company access

As a company member, I want to see my role and its permissions so that I understand what I can do.

**Status:** Current
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Account → Your access; Team & access
**Documentation:** [Account](../../docs-src/using/account.md#your-access) · [Team & access](../../docs-src/using/team-access.md)
**Source:** [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx); [AccountView.tsx](../../apps/frontend/src/components/account/AccountView.tsx); [CurrentAccessSection.tsx](../../apps/frontend/src/components/account/CurrentAccessSection.tsx)

## Acceptance criteria

- **Your access** and its permission summary live in **Account**. Owner and Admin can also see their role on their own **You** row in **Members**. The left menu has no company name or role label.
- Owners and Admins with management access can open member management. Other roles see who manages invitations and access. During **View as member**, the section shows the viewed role with the read-only grant and the management controls stay closed.
- Email confirmation, admission and joining can stop entry before the app opens. If the app opens without an active company, Team & access stays behind the company-recovery screen.
- Owners and Admins start on **Members** with **Invitations** and **Waiting for approval** alongside it. Only the Owner sees the **Transfer ownership** tab. Choosing a section switches content in place without changing the page URL. The **Active** and **Suspended** member controls mark the selected list with an underline and a tinted background.

## User flow

```mermaid
flowchart TD
    Open["Open Team & access"] --> Manage["Review members, invitations and access requests"]
    Account["Open Account"] --> Role["See your role and access summary"]
    Role --> Expand["Select See all permissions"]
    Expand --> Review["Review what the role can do"]
    Review --> Hide["Select Hide all permissions"]
    Hide --> Role
    Role -->|Member management available| You["See your role on your You row"]
    Limited["Pre-app access gate"] --> Step["Read the next access step"]
    Missing["App opens without an active company"] --> Recovery["Read the company-recovery message"]
```

## Code flow

```mermaid
flowchart TD
  route["Team & access renders the membership tabs"] --> members["Show company members and available management controls"]
  account["Account renders Your access"] --> grant["Read resolved effective access grant and role"]
  grant -->|Waiting| pending["Defer permission controls"]
  grant -->|Resolved| accessSection["CurrentAccessSection renders effective role and summary"]
  accessSection -->|View as member| projected["Use target role and read-only summary"]
  accessSection -->|See all permissions| list["PermissionList maps the grant to status icons and accessible text"]
  list -->|Hide all permissions| accessSection
```

**Code references:** [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx#L127) · [Owner-only tab check](../../apps/frontend/src/components/team/TeamAccessView.tsx#L150) · [AccountView.tsx](../../apps/frontend/src/components/account/AccountView.tsx#L93) · [CurrentAccessSection.tsx](../../apps/frontend/src/components/account/CurrentAccessSection.tsx#L53) · [MemberRow.tsx](../../apps/frontend/src/components/team/MemberRow.tsx#L65) · [AppEntryGate.tsx](../../apps/frontend/src/components/AppEntryGate.tsx#L24) · [masquerade_control_service.ts](../../apps/backend/app/services/auth/masquerade_control_service.ts#L102)
