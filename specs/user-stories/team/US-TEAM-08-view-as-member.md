# US-TEAM-08 — View the company as a member

As an Owner or Admin, I want to view the app as another active member ranked at or below me so that I can understand what that member sees.

**Status:** Current
**Access:** Owner, Admin; another active member ranked at or below you is the target
**Entry:** Team & access → Members → View the app as this member
**Documentation:** [Roles and permissions](../../docs/getting-started/roles-and-permissions.md)
**Source:** [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx); [MasqueradeBanner.tsx](../../../apps/frontend/src/components/MasqueradeBanner.tsx)

## Acceptance criteria

- On the row of another active member ranked at or below you, the eye button (**View the app as {member}**) opens **View as this member?**; **View as member** starts the view as that member and **Cancel** closes the dialog.
- The row's action availability comes from the server-projected `mayMasquerade` value; hiding the action is not the write or read authorization check.
- A banner reads **Viewing as {name}** with **Ends {time}** and offers **End now**; a **Retry** control appears when the view as that member needs to be restored.
- The view as a member is read-only and expires after 15 minutes. Ending or expiry restores the real projection. If the status or read cannot be reconciled, the app keeps the affected data closed and offers recovery. Signing out ends the sign-in for this browser.
- Other signed-in sessions observe the same view as that member, or its end, on their next request.
- A change sent from a page loaded before View as member started or ended is refused, and the page says it is out of date and to refresh and try again.

## User flow

```mermaid
flowchart TD
    Row["Open an active member's row"] --> Confirm["Select View the app as {member}, then View as member"]
    Confirm --> View["Read-only app opens with member banner and expiry"]
    View --> End["Select End now"]
    End --> Own["Return to your own company view"]
    View --> Retry["If the view as that member needs restoring, select Retry or End now"]
    View --> Expired["On expiry, recover the real company view"]
```

## Code flow

```mermaid
flowchart TD
  read["GET members reads one page of a member list"] --> projection["MemberDirectoryService.list projects mayMasquerade from active status, distinct actor and role rank"]
  projection --> row["MemberRow renders View the app as this member only when mayMasquerade is true"]
  row --> dialog["MemberConfirmations asks View as member or Cancel"]
  dialog -->|Cancel| close["Close without starting"]
  dialog -->|Confirm| flush["masqueradeModel requires settled planning and suspends writes before starting"]
  flush -->|Cannot start| refused["Show start error"]
  flush -->|Ready| start["MasqueradeController.store passes targetUserId and expected token to MasqueradeControlService.startMasquerade"]
  start --> policy["View as member package checks real sign-in and registered authority for company and target rank"]
  policy -->|Refused| refused
  policy -->|View-only context returned| load["Load target grant and canonical read-only projection"]
  load -->|Failed| recovery["Keep unsafe projection closed; offer Retry"]
  recovery --> load
  load -->|Ready| banner["AppShell shows MasqueradeBanner"]
  banner --> request["Ongoing reads use web_effective and the current View as member context"]
  request -->|Write, restricted read or invalid context| denied["Server refuses"]
  request -->|Planning read admitted| scope["resolveEffectiveReadUser rechecks both roles in the actor transaction"]
  scope -->|Ineligible| denied
  scope -->|Eligible| access["resolvePlanningAccess checks the effective member’s planning:read permission"]
  access -->|Refused| denied
  access -->|Allowed| view["Serve target's read projection"]
  banner -->|End now| stop["MasqueradeController.destroy validates matching context and passes only that context to endMasquerade"]
  transition["Retained browser company transition sends reason company_switch"] --> stop
  stop -->|Matching context| finish["MasqueradeControlService passes context to Masquerade; package records stopped, expired or control_noop"]
  finish -->|Ended| real["Reload real or destination projection"]
  stop -->|Refusal or reply lost| status["Read authoritative View as member status before restoring"]
  finish -->|Refusal or unconfirmed outcome| status
  banner -->|Expiry or context loss detected| status
  status -->|Inactive| real
  status -->|Active| recovery
  status -->|Read or projection cannot be reconciled| endError["Keep affected projection closed and show recovery error"]
```

The retained internal company transition requests an end before selecting its destination. The stop controller validates the sent reason but forwards only the checked context. The package records `control_noop` when already idle. See [signed-in requests](../REFERENCE.md#signed-in-requests) for how an admitted view-as context reaches the actor transaction.

**Code references:** [MembersController.index](../../../apps/backend/app/controllers/members_controller.ts#L30) · [MemberDirectoryService.list](../../../apps/backend/app/services/membership/member_directory_service.ts#L154) · [mayMasquerade](../../../apps/backend/app/services/membership/member_directory_service.ts#L279) · [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx#L100) · [MasqueradeBanner.tsx](../../../apps/frontend/src/components/MasqueradeBanner.tsx#L24) · [masqueradeModel.ts](../../../apps/frontend/src/auth/masqueradeModel.ts#L171) · [masqueradeModel.ts](../../../apps/frontend/src/auth/masqueradeModel.ts#L275) · [masquerade_controller.ts](../../../apps/backend/app/controllers/masquerade_controller.ts#L39) · [masquerade_controller.ts](../../../apps/backend/app/controllers/masquerade_controller.ts#L75) · [masquerade.ts](../../../apps/backend/app/validators/masquerade.ts#L12) · [Native callback registration](../../../apps/backend/providers/package_callbacks_provider.ts#L85) · [15-minute lifetime](../../../apps/backend/config/masquerade.ts#L36) · [masquerade_authority_service.ts](../../../apps/backend/app/services/auth/masquerade_authority_service.ts#L13) · [routes.ts](../../../apps/backend/start/routes.ts#L35) · [masquerade_control_service.ts](../../../apps/backend/app/services/auth/masquerade_control_service.ts#L117) · [masquerade_mode_service.ts](../../../apps/backend/app/services/auth/masquerade_mode_service.ts#L36) · [planning_access_service.ts](../../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [masquerade.spec.ts](../../../apps/backend/tests/functional/auth/masquerade.spec.ts#L436)
