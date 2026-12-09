import { spawnSync } from 'node:child_process'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import { resetState } from '#tests/helpers/state_fixture'
import { clearIdentities, createIdentity } from '#tests/helpers/identities'
import { freshDatabase } from '#tests/helpers/fresh_database'

test.group('e2e identity admission', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
  })

  test('admits an identity with no admission record and one with a pending request', async ({
    assert,
    db: dbAssert,
  }) => {
    const databasePath = app.config.get<string>('database.connections.sqlite.connection.filename')
    const fresh = await createIdentity('bruce.wayne@wayne.example', { admitted: false })
    const pending = await createIdentity('clark.kent@wayne.example', { admitted: false })
    const now = new Date().toISOString()
    await db
      .table('account_admissions')
      .insert({ user_id: pending, requested_at: now, created_at: now, updated_at: now })

    // The script opens its own SQLite copy; closing it inside this process would drop the
    // process's file locks under the test database, so it runs in a child as the E2E server runs it.
    // With a role it calls the shared writer on an open database, as the test helpers do.
    const admitIdentity = (email: string, role?: string) =>
      spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `const [script, file, email, role] = process.argv.slice(1)
const { admitIdentity, admitIdentityInDatabase } = await import(script)
const { DatabaseSync } = await import('node:sqlite')
if (!role) admitIdentity(file, email)
else {
  const database = new DatabaseSync(file)
  try { admitIdentityInDatabase(database, email, { invitedRole: role }) } finally { database.close() }
}`,
          app.makeURL('scripts/e2e_identity.mjs').href,
          databasePath,
          email,
          ...(role ? [role] : []),
        ],
        { stdio: ['ignore', 'ignore', 'inherit'] }
      ).status
    for (const userId of [fresh, pending]) assert.isFalse(await admission.isAdmitted(userId))
    assert.equal(admitIdentity('bruce.wayne@wayne.example'), 0)
    assert.equal(admitIdentity('clark.kent@wayne.example', 'editor'), 0)
    // A pending request has no invitation yet, so the role is recorded with the operator's.
    await dbAssert.assertHas('account_admissions', { user_id: pending, invited_role: 'editor' })

    for (const userId of [fresh, pending]) {
      const { approval_decided_at: decidedAt } = await db
        .from('account_admissions')
        .where('user_id', userId)
        .select('approval_decided_at')
        .firstOrFail()
      // The decision updates the row: `updated_at` is the decision time.
      await dbAssert.assertHas('account_admissions', {
        user_id: userId,
        invitation_source: 'operator',
        approval_status: 'approved',
        approval_actor_kind: 'operator',
        approval_actor_id: null,
        updated_at: decidedAt,
      })
      // The package's own reading of the row, so a rule it adds fails here before E2E.
      assert.isTrue(await admission.isAdmitted(userId))
    }
  })
})
