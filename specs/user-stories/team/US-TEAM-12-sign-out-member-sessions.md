# US-TEAM-12 — Sign out a member everywhere

As an Owner or Admin, I want to end a member's sessions without changing their access so that the member must sign in again on each device.

**Status:** Current
**Access:** Owner or Admin with member-management authority. The target must be another manageable member; the current actor and Owner are ineligible. Active and suspended members can be targets.
**Entry:** Team & access → Members → Active or Suspended → More actions → Sign out everywhere
**Documentation:** [Stop access](../../docs/admin/invite-teammates.md#stop-access)
**Source:** [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx); [MemberConfirmations.tsx](../../../apps/frontend/src/components/team/MemberConfirmations.tsx)
**Coverage:** [Member session revocation](../../../apps/backend/tests/functional/membership/member_session_revocation.spec.ts)

## Acceptance criteria

- **Sign out everywhere** appears in **More actions** for another manageable member, active or suspended, and asks **Sign this member out everywhere?** The confirm action is **Sign out everywhere**. The current actor and the Owner cannot be selected.
- On confirmation, all the member's sessions end. Their next request asks them to sign in again; their membership and role stay unchanged. The action is refused while viewing as a member.
- A confirmed result shows a notice. A refusal shows its error. An uncertain result shows a warning and reconciles member access before another attempt.

## User flow

```mermaid
flowchart TD
  open["Open Team & access"] --> row["Find a manageable member in Members → Active or Suspended"]
  row --> action["More actions → Sign out everywhere"]
  action --> confirm{"Sign this member out everywhere?"}
  confirm -->|Cancel| closed["Close without changing sessions"]
  confirm -->|Confirm| request["End the member's sessions"]
  request -->|Confirmed| signedOut["Show notice; member must sign in on each device"]
  request -->|Refused| error["Read the refusal"]
  request -->|Outcome unclear| reconcile["Read the warning and wait for member-access reconciliation"]
```

## Code flow

```mermaid
flowchart TD
  row["MemberRow offers Sign out everywhere for a manageable member, including a suspended member"] --> dialog["MemberConfirmations builds the confirmation copy and asks for confirmation"]
  dialog -->|Cancel| close["Close without request"]
  dialog -->|Confirm| mutation["createMemberMutations dispatches the injected revokeMemberSessions mutation"]
  mutation --> gate["Masquerade context middleware, effective guard and company scope check the DELETE request"]
  gate -->|View as member or route access refused| error
  response["Return success receipt or refusal response"]
  gate -->|Allowed| controller["MemberSessionsController validates the DELETE request"]
  controller --> request["MemberMutationRequestService runs the operation"]
  request -->|Management permission refused| response
  request -->|Matching operation receipt with current management access| closeStreams
  request -->|New authorised operation| service["MemberMutationService.revokeSessions checks the target and live management authority"]
  service -->|Missing, self, Owner or higher-ranked target| refuse["Refuse without revoking"]
  service -->|Eligible target| revoke["Account Kit revokes all target sessions and audit is written in the transaction"]
  revoke --> receipt["Commit revocation count with the account operation receipt"]
  receipt --> closeStreams["After the transaction, MemberSessionsController closes the member’s planning event streams"]
  closeStreams --> response
  refuse --> response
  response --> read["createMemberMutations handles the resolved mutation or classifies the thrown failure"]
  read -->|Confirmed| notice["Show success notice"]
  read -->|Refused| error["Show refusal"]
  mutation -->|No response or transport failure| reconcile
  read -->|Unknown result| reconcile["Show uncertainty and reconcile member access"]
```

The browser sends no account-operation headers. For a direct API request with a matching `X-Account-Operation-Id` and `Idempotency-Key` pair, the server rechecks current member-management access before returning the prior receipt and does not revoke sessions again. The API returns the member ID and revoked session count; the browser shows a confirmation.

**Code references:** [MemberRow manage gate and menu items](../../../apps/frontend/src/components/team/MemberRow.tsx#L278) · [Session revocation menu item](../../../apps/frontend/src/components/team/MemberRow.tsx#L180) · [Confirmation rendering](../../../apps/frontend/src/components/team/MemberConfirmations.tsx#L91) · [Confirmation wording](../../../apps/frontend/src/components/team/memberConfirmationCopy.ts#L34) · [Mutation result handling](../../../apps/frontend/src/components/team/createMemberMutations.ts) · [TanStack mutation producer](../../../apps/frontend/src/components/team/useMembersOrchestration.ts#L279) · [Session revocation response reader](../../../apps/frontend/src/components/team/useMembersOrchestration.ts) · [Masquerade context middleware](../../../apps/backend/start/kernel.ts#L46) · [Member sessions route](../../../apps/backend/start/routes/membership.ts#L19) · [member_sessions_controller.ts](../../../apps/backend/app/controllers/member_sessions_controller.ts#L26) · [member_mutation_request_service.ts](../../../apps/backend/app/services/membership/member_mutation_request_service.ts#L38) · [member_mutation_service.ts](../../../apps/backend/app/services/membership/member_mutation_service.ts#L117) · [View-as refusal coverage](../../../apps/backend/tests/functional/membership/member_session_revocation.spec.ts#L227)
