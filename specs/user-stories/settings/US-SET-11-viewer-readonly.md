# US-SET-11 — Review my Viewer permissions

As a Viewer, I want to see which actions my role allows so that I know how I can use the company.

**Status:** Current
**Access:** Viewer. The permissions list is available to all roles and shows their effective grant.
**Entry:** Account → Your access → See all permissions
**Documentation:** [Account](../../docs/using/account.md#your-access)
**Source:** [CurrentAccessSection.tsx](../../../apps/frontend/src/components/account/CurrentAccessSection.tsx); [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx)

## Acceptance criteria

- **Your access** shows the effective role and lets the person **See all permissions** or **Hide all permissions**. The check or cross indicates the permission visually. Screen readers announce **Allowed** or **Not allowed**.
- A Viewer can read authorised planning data. The server independently checks each requested action. See [Check company access](../team/US-TEAM-01-check-access.md) for the complete permission view.

## User flow

```mermaid
flowchart TD
  open["Open Account → Your access"] --> list["Select See all permissions"]
  list --> read["Review the permissions available to Viewer"]
  read --> hide["Select Hide all permissions"]
```

## Code flow

```mermaid
flowchart TD
  view["AccountView renders CurrentAccessSection with the effective grant"] -->|See all permissions| list["PermissionList maps grants to status icons and screen-reader text"]
  list -->|Hide all permissions| view
```

See [Check company access](../team/US-TEAM-01-check-access.md#code-flow) for the grant and pending-permission branches.

**Code references:** [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx#L93) · [CurrentAccessSection.tsx](../../../apps/frontend/src/components/account/CurrentAccessSection.tsx#L53) · [PermissionList](../../../apps/frontend/src/components/account/CurrentAccessSection.tsx#L30)
