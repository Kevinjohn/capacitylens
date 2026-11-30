# US-TEAM-01 — Check company access

As a company member, I want to see my role and its permissions so that I understand what I can do.

**Status:** Current
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Team & access → Your access
**Documentation:** [Team & access](../../docs-src/using/team-access.md)
**Source:** [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx)

## Acceptance criteria

- **Your access** shows the member’s role and a summary of what it allows. It is the only place the app states the signed-in person’s role; the left menu does not show a company name or role label. **See all permissions** expands a list marking each capability with a check or cross and screen-reader text of **Allowed** or **Not allowed** (view the schedule, edit scheduling data, manage members and invites, see time-off notes, see private real names, transfer ownership); **Hide all permissions** collapses it.
- Owners and Admins with management access can open member management. Other roles see who manages invitations and access. During **View as member**, the card shows the viewed role with the read-only grant and the management controls stay closed.
- A signed-in person without company access sees the applicable limited-access screen instead of Team & access.

## User flow

```mermaid
flowchart TD
    Open["Open Team & access"] --> Role["See your role and access summary (the only place the role is stated)"]
    Role --> Expand["Select See all permissions"]
    Expand --> Review["Review what the role can do"]
    Review --> Hide["Select Hide all permissions"]
    Hide --> Role
    Other["Limited access"] --> Note["Read the relevant note or next step"]
```

## Code flow

```mermaid
flowchart TD
  route["Team & access renders TeamAccessView"] --> grant["Read resolved effective access grant, role and visibility flags"]
  grant -->|Waiting| pending["Defer permission and management controls"]
  grant -->|Resolved| card["CurrentAccessCard renders effective role and summary"]
  card -->|View as member| projected["Use target role and read-only summary; management is unavailable"]
  card -->|See all permissions| list["PermissionList maps the grant to status icons and accessible text"]
  list -->|Hide all permissions| card
```

**Code references:** [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx#L42) · [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx#L81) · [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx#L154) · [masquerade_control_service.ts](../../apps/backend/app/services/auth/masquerade_control_service.ts#L102)
