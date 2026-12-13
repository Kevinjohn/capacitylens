# US-TEAM-01 — Check company access

As a company member, I want to see my role and its permissions so that I understand what I can do.

**Status:** Current
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Team & access → Your access
**Documentation:** [Team & access](../../docs-src/using/team-access.md)
**Source:** [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx)

## Acceptance criteria

- **Your access** shows the member’s role and a summary of what it allows. Owner and Admin can also see their role on their own **You** row in **Members**. The left menu has no company name or role label. **See all permissions** expands a list marking each capability with a check or cross and screen-reader text of **Allowed** or **Not allowed** (view the schedule, edit scheduling data, manage members and invites, see time-off notes, see private real names, transfer ownership); **Hide all permissions** collapses it.
- Owners and Admins with management access can open member management. Other roles see who manages invitations and access. During **View as member**, the section shows the viewed role with the read-only grant and the management controls stay closed.
- Email confirmation, admission and joining can stop entry before the app opens. If the app opens without an active company, Team & access stays behind the company-recovery screen.
- Owners and Admins start on **Members** with **Invitations** and **Waiting for approval** alongside it. **Your access** appears below the selected list for managers and first for other roles. Choosing a section switches content in place without changing the page URL. The **Active** and **Suspended** member controls mark the selected list with an underline and a tinted background.

## User flow

```mermaid
flowchart TD
    Open["Open Team & access"] --> Role["See your role and access summary"]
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
  route["Team & access renders TeamAccessView"] --> grant["Read resolved effective access grant, role and visibility flags"]
  grant -->|Waiting| pending["Defer permission and management controls"]
  grant -->|Resolved| accessSection["CurrentAccessSection renders effective role and summary"]
  accessSection -->|View as member| projected["Use target role and read-only summary; management is unavailable"]
  accessSection -->|See all permissions| list["PermissionList maps the grant to status icons and accessible text"]
  list -->|Hide all permissions| accessSection
```

**Code references:** [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx#L49) · [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx#L71) · [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx#L134) · [MemberRow.tsx](../../apps/frontend/src/components/team/MemberRow.tsx#L65) · [AppEntryGate.tsx](../../apps/frontend/src/components/AppEntryGate.tsx#L24) · [masquerade_control_service.ts](../../apps/backend/app/services/auth/masquerade_control_service.ts#L102)
