# US-TEAM-14 — Suspend a member

As an Owner or Admin, I want to suspend a manageable member so that they immediately lose company access while their role and history remain intact.

**Status:** Current
**Access:** Owner or Admin with current member-management authority. Another manageable active member is required; the actor and Owner cannot be suspended.
**Entry:** Team & access → Members → More actions → Suspend
**Documentation:** [Stop access](../../docs/admin/invite-teammates.md#stop-access)
**Source:** [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx); [MemberConfirmations.tsx](../../../apps/frontend/src/components/team/MemberConfirmations.tsx)

## Acceptance criteria

- **Suspend** appears in More actions for an eligible active member. It asks **Suspend this member?** with **Suspend** and **Cancel**. Cancel closes without changing membership.
- Confirming signs the member out of all sessions in the same transaction, changes their status to suspended, keeps their role and history, and moves them to **Suspended**. They cannot restore access themselves.
- A successful change shows **Member access updated.** and refreshes the member lists. A refusal shows its error. An uncertain reply warns and reconciles authoritative access before another attempt. The Owner and current actor cannot be suspended.
- Suspending does not grant or remove admission approval. If approval is also needed, use [Approve or decline company admission](../settings/US-SET-19-company-admission.md).

## User flow

```mermaid
flowchart TD
  row["Open a manageable active member's row"] --> menu["More actions → Suspend"]
  menu --> confirm{"Suspend this member?"}
  confirm -->|Cancel| close["Close without changing membership"]
  confirm -->|Suspend| request["End access and all sign-ins"]
  request -->|Success| inactive["Select Suspended and see the member with the same role"]
  request -->|Refused| error["Read the refusal"]
  request -->|Outcome unclear| reconcile["Read the warning and wait for access reconciliation"]
```
