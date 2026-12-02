import { DatabaseSync } from 'node:sqlite'

/**
 * Records the operator invitation and approval for a confirmed identity in an open database,
 * standing in for the operator's approval a real installation needs. An existing row keeps its
 * invitation evidence and any pending request; its approval is replaced.
 * @throws When the identity is absent.
 */
export function admitIdentityInDatabase(db, email, { invitedRole = null } = {}) {
  const user = db
    .prepare('SELECT id, email FROM users WHERE lower(email) = ?')
    .get(email.toLowerCase())
  if (!user) throw new Error(`Missing E2E identity for ${email}`)
  const now = new Date().toISOString()
  db.prepare(
    `INSERT INTO account_admissions
       (user_id, invited_email, invited_role, invitation_source, invitation_recorded_at,
        approval_status, approval_actor_kind, approval_decided_at, created_at, updated_at)
     VALUES (?, ?, ?, 'operator', ?, 'approved', 'operator', ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET
       invited_email = coalesce(invited_email, excluded.invited_email),
       invited_role = iif(invitation_recorded_at IS NULL, excluded.invited_role, invited_role),
       invitation_source = coalesce(invitation_source, excluded.invitation_source),
       invitation_recorded_at = coalesce(invitation_recorded_at, excluded.invitation_recorded_at),
       approval_status = 'approved',
       approval_actor_kind = 'operator',
       approval_actor_id = NULL,
       approval_decided_at = excluded.approval_decided_at,
       updated_at = excluded.updated_at`
  ).run(user.id, user.email, invitedRole, now, now, now, now)
}

/**
 * Admits a confirmed identity in a disposable E2E database file.
 * @throws When the identity is absent.
 */
export function admitIdentity(databasePath, email) {
  const db = new DatabaseSync(databasePath)
  try {
    db.exec('PRAGMA busy_timeout = 5000')
    admitIdentityInDatabase(db, email)
  } finally {
    db.close()
  }
}
