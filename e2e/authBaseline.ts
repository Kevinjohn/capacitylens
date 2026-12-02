import type { DatabaseSync } from 'node:sqlite'

interface BaselineAdministrator {
  id: string
  email: string
  memberships: number
}

/**
 * Read the verified and admitted identity installed by the auth fixture launcher. Approval counts
 * only with the evidence Account Admission reads (`readApprovalEvidence`): a decision time, and an
 * operator with no actor id or a user actor. CapacityLens requires no invitation evidence.
 */
export function readBaselineAdministrator(
  db: DatabaseSync,
  email: string
): BaselineAdministrator | undefined {
  return db
    .prepare(
      `SELECT users.id, users.email, COUNT(memberships.id) AS memberships
       FROM users
       JOIN account_admissions ON account_admissions.user_id = users.id
       LEFT JOIN memberships ON memberships.user_id = users.id
       WHERE users.email = ?
         AND users.email_verified_at IS NOT NULL
         AND account_admissions.approval_status = 'approved'
         AND account_admissions.approval_decided_at IS NOT NULL
         AND (account_admissions.approval_actor_kind = 'user'
           OR (account_admissions.approval_actor_kind = 'operator'
             AND account_admissions.approval_actor_id IS NULL))
       GROUP BY users.id, users.email`
    )
    .get(email) as BaselineAdministrator | undefined
}
