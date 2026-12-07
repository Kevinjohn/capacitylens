# US-TEAM-11 — Record member sign-ins

As an Owner, I want to enable member sign-in recording so that I can see whether each member has signed in.

**Status:** Hidden — server capability retained; no current product control.
**Access:** Owner; the control is not currently rendered
**Entry:** Team & access → Members (control hidden)
**Documentation:** [Invite teammates](../../docs-src/admin/invite-teammates.md)
**Source:** [MembersSection.tsx](../../apps/frontend/src/components/team/MembersSection.tsx)

## Acceptance criteria

The following retained control is unavailable in the current interface.

| Field                  | Control | Required/default/conditions                 |
| ---------------------- | ------- | ------------------------------------------- |
| Record member sign-ins | Switch  | Owner-only control; not currently rendered. |

- The related **Signed in** column is also hidden. The retained route takes a required Boolean `enabled`, replies with that value and leaves observations unchanged when the setting already matches. Tracking is off when unset.

## User flow

Intended owner flow (unavailable in the current interface):

```mermaid
flowchart TD
    Owner["Intended, unavailable: Owner opens Team & access → Members"] --> Toggle["Intended, unavailable: turn on Record member sign-ins"]
    Toggle --> Review["Intended, unavailable: review Signed in status in member list"]
```

## Code flow

```mermaid
flowchart TD
  screen["MembersSection renders member controls and directory"] --> hidden["The current browser renders neither a tracking toggle nor a Signed in column"]
  api["Retained PUT /api/v1/companies/:companyId/member-sign-in-tracking"] --> auth["MemberSignInTrackingController checks members:signInTracking"]
  auth -->|Denied| refusal["Refuse request"]
  auth -->|Allowed| tracking["MemberSignInTrackingService.changeTracking reads current state and calls setTracking in transaction"]
  tracking -->|Newly enabled| window["Begin observation window and confirm the enabling Owner"]
  tracking -->|Newly disabled| remove["Erase retained observations"]
  tracking -->|Unchanged| same["Return setting without changing observations or writing audit"]
  login["Successful password sign-in calls MemberSignInTrackingService.recordSignIn"] --> producer["Record an observation for active memberships where tracking is enabled"]
  status["Changed member status"] --> erase["MemberSignInTrackingService.resetSignIn clears that member's observation"]
  window --> audit["Write audit for a changed setting"]
  remove --> audit
  audit --> reply["Return saved enabled value"]
  same --> reply
  audit --> directory["A later MemberDirectoryService.read returns Boolean when enabled, or null when disabled"]
  producer --> directory
  erase --> directory
```

**Code references:** [MembersSection.tsx](../../apps/frontend/src/components/team/MembersSection.tsx#L173) · [MembersSection.tsx](../../apps/frontend/src/components/team/MembersSection.tsx#L378) · [membership.ts](../../apps/backend/start/routes/membership.ts#L18) · [member_sign_in_tracking_controller.ts](../../apps/backend/app/controllers/member_sign_in_tracking_controller.ts#L26) · [member_sign_in_tracking_service.ts](../../apps/backend/app/services/membership/member_sign_in_tracking_service.ts#L28) · [member_sign_in_tracking_service.ts](../../apps/backend/app/services/membership/member_sign_in_tracking_service.ts#L94) · [password_sign_in_service.ts](../../apps/backend/app/services/auth/password_sign_in_service.ts#L74) · [member_directory_service.ts](../../apps/backend/app/services/membership/member_directory_service.ts#L292) · [member_mutation_service.ts](../../apps/backend/app/services/membership/member_mutation_service.ts#L89) · [tracking_lifecycle.spec.ts](../../apps/backend/tests/functional/membership/tracking_lifecycle.spec.ts#L34)
