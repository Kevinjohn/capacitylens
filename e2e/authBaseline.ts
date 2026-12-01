import type { DatabaseSync } from 'node:sqlite'

interface BaselineAdministrator {
  id: string
  email: string
  memberships: number
}

/** Read the verified and admitted identity installed by the auth fixture launcher. */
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
       GROUP BY users.id, users.email`
    )
    .get(email) as BaselineAdministrator | undefined
}
