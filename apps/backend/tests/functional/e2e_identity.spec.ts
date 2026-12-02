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
    const admitIdentity = (email: string) =>
      spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `const [script, file, email] = process.argv.slice(1)
const { admitIdentity } = await import(script)
admitIdentity(file, email)`,
          app.makeURL('scripts/e2e_identity.mjs').href,
          databasePath,
          email,
        ],
        { stdio: ['ignore', 'ignore', 'inherit'] }
      ).status
    for (const userId of [fresh, pending]) assert.isFalse(await admission.isAdmitted(userId))
    assert.equal(admitIdentity('bruce.wayne@wayne.example'), 0)
    assert.equal(admitIdentity('clark.kent@wayne.example'), 0)

    for (const userId of [fresh, pending]) {
      await dbAssert.assertHas('account_admissions', {
        user_id: userId,
        invitation_source: 'operator',
        approval_status: 'approved',
        approval_actor_kind: 'operator',
        approval_actor_id: null,
      })
      // The package's own reading of the row, so a rule it adds fails here before E2E.
      assert.isTrue(await admission.isAdmitted(userId))
    }
  })
})
