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
- A banner reads **Viewing as {name}** with **Ends {time}** and offers **End now**.
- The view as a member is read-only and expires after 15 minutes. Starting, ending, expiry, or observing a cross-tab or server-ended boundary change performs a full page reload to `/` so permissions, caches, and planning state always bootstrap cleanly from the server. Signing out ends the sign-in for this browser.
- Other signed-in sessions observe the same view as that member, or its end, on their next request and reload cleanly when the effective identity changes.
- A change sent from a page loaded before View as member started or ended is refused, and the page reloads cleanly back into the authoritative server state.

## User flow

```mermaid
flowchart TD
    Row["Open an active member's row"] --> Confirm["Select View the app as {member}, then View as member"]
    Confirm -->|Refused or another write is in progress| Error["Read the start error and try again when ready"]
    Confirm -->|Started| View["App reloads cleanly to / in read-only member view with banner and expiry"]
    View --> End["Select End now"]
    End -->|Confirmed or server already ended it| Own["App reloads cleanly to / in your own company view"]
    End -->|Still active after an error| View
    View --> Expired["On expiry or server-ended context, reload cleanly to /"]
```

## Code flow

```mermaid
flowchart TD
  read["GET members reads one page of a member list"] --> projection["MemberDirectoryService.listManaged projects mayMasquerade from active status, distinct actor and role rank"]
  projection --> row["MemberRow renders View the app as this member only when mayMasquerade is true"]
  row --> dialog["MemberConfirmations asks View as member or Cancel"]
  dialog -->|Cancel| close["Close without starting"]
  dialog -->|Confirm| guard["masqueradeModel requires inactive mode and no planning write in progress"]
  guard -->|Cannot start| refused["Show start error"]
  guard -->|Ready| start["MasqueradeController.store passes targetUserId to MasqueradeControlService.startMasquerade"]
  start --> policy["View as member package checks real sign-in and registered authority for company and target rank"]
  policy -->|Refused or reply lost| startCheck["MasqueradeModel.start checks authoritative status"]
  startCheck -->|Active| reloadStart
  startCheck -->|Inactive or check failed| refused
  policy -->|View-only context returned| reloadStart["Reload browser to / so bootstrap loads the target member cleanly"]
  reloadStart --> boot["Cold boot adopts active masquerade before selecting active company"]
  warm["Warm tab receives authoritative status through session recheck"] -->|Different active context| reloadStart
  warm -->|Server ended mode| recover
  warm -->|Same token| banner
  boot --> banner["AppShell shows MasqueradeBanner"]
  banner --> request["Ongoing reads use web_effective and the current View as member context"]
  request -->|Write, restricted read or invalid context| denied["Server refuses"]
  request -->|Planning read admitted| scope["resolveEffectiveReadUser rechecks both roles in the actor transaction"]
  scope -->|Ineligible| denied
  scope -->|Eligible| access["resolvePlanningAccess checks the effective member’s planning:read permission"]
  access -->|Refused| denied
  access -->|Allowed| view["Serve target's read projection"]
  banner -->|End now| stop["MasqueradeController.destroy validates matching context and passes only that context to endMasquerade"]
  stop -->|Matching context| finish["MasqueradeControlService passes context to Masquerade; package records stopped, expired or control_noop"]
  finish -->|Ended| reloadEnd["Reload browser to / back into the real user's view"]
  stop -->|Refusal or reply lost| reconcile["Check authoritative masquerade status; reload if already ended, otherwise show error"]
  banner -->|Expiry deadline reached| expiry["Poll reconcileMasqueradeStatus with bounded retry backoff until server ends mode"]
  expiry -->|Inactive| reloadEnd
  denied -->|E_MASQUERADE_CONTEXT_CHANGED or E_MASQUERADE_CONTEXT_REQUIRED| recover["restoreServerEndedProjection performs bounded reload to /"]
```

Company switching is disabled while View as member is active; ending View as member reloads to `/` first. The stop controller validates the sent reason and forwards the checked context; the package records `control_noop` when already idle. See [signed-in requests](../REFERENCE.md#signed-in-requests) for how an admitted view-as context reaches the actor transaction.

**Code references:** [MembersController.index](../../../apps/backend/app/controllers/members_controller.ts#L30) · [MemberDirectoryService.listManaged](../../../apps/backend/app/services/membership/member_directory_service.ts#L146) · [mayMasquerade](../../../apps/backend/app/services/membership/member_directory_service.ts#L267) · [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx#L100) · [MasqueradeBanner.tsx](../../../apps/frontend/src/components/MasqueradeBanner.tsx#L22) · [masqueradeModel.start](../../../apps/frontend/src/auth/masqueradeModel.ts#L123) · [masqueradeModel.adoptStatus](../../../apps/frontend/src/auth/masqueradeModel.ts#L214) · [masquerade_controller.ts](../../../apps/backend/app/controllers/masquerade_controller.ts#L43) · [masquerade_controller.ts](../../../apps/backend/app/controllers/masquerade_controller.ts#L86) · [masquerade.ts](../../../apps/backend/app/validators/masquerade.ts#L12) · [Native callback registration](../../../apps/backend/providers/package_callbacks_provider.ts#L90) · [15-minute lifetime](../../../apps/backend/config/masquerade.ts#L36) · [masquerade_authority_service.ts](../../../apps/backend/app/services/auth/masquerade_authority_service.ts#L14) · [routes.ts](../../../apps/backend/start/routes.ts#L35) · [masquerade_control_service.ts](../../../apps/backend/app/services/auth/masquerade_control_service.ts#L117) · [masquerade_mode_service.ts](../../../apps/backend/app/services/auth/masquerade_mode_service.ts#L36) · [planning_access_service.ts](../../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [masquerade.spec.ts](../../../apps/backend/tests/functional/auth/masquerade.spec.ts#L438)
