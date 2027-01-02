# US-TEAM-12 — Sign out a member everywhere

As an Owner or Admin, I want to end a member's sessions without changing their access so that the member must sign in again on each device.

**Status:** Current
**Access:** Owner or Admin with member-management authority. The target must be another member they can manage in every company that member belongs to; the current actor and Owner are ineligible. Active and suspended members can be targets.
**Entry:** Team & access → Members → Active or Suspended → More actions → Sign out everywhere
**Documentation:** [Stop access](../../docs/admin/invite-teammates.md#stop-access)
**Source:** [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx); [MemberConfirmations.tsx](../../../apps/frontend/src/components/team/MemberConfirmations.tsx)
**Coverage:** [Member session revocation](../../../apps/backend/tests/functional/membership/member_session_revocation.spec.ts); [interrupted sign-out](../../../e2e/members.auth.spec.ts)

## Acceptance criteria

- **Sign out everywhere** appears in **More actions** for another manageable member, active or suspended, and asks **Sign this member out everywhere?** The confirm action is **Sign out everywhere**. The current actor and the Owner cannot be selected.
- Sessions belong to the whole account. If the member also belongs to a company where the caller cannot manage them, the action is refused and no session ends.
- On confirmation, all the member's sessions end, and live planning updates stop in every company. Their next request asks them to sign in again; their membership and role stay unchanged. The action is refused while viewing as a member.
- A confirmed result shows a notice. A refusal shows its error. If the response is interrupted, the app refreshes member access and warns that another sign-out also ends any new sessions. The member list cannot confirm whether sessions ended.
- The API returns the member ID and the number of sessions ended. Repeating a request with the same `X-Account-Operation-Id` and `Idempotency-Key` returns the original result without ending sessions again, if the caller can still manage members.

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
  request -->|Outcome unclear| reconcile["Member access refreshes; read the warning before signing them out again"]
```
