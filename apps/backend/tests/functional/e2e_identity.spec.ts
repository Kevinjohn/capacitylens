import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { admitIdentity } from '../../scripts/e2e_identity.mjs'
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
    db: dbAssert,
  }) => {
    const databasePath = app.config.get<string>('database.connections.sqlite.connection.filename')
    const fresh = await createIdentity('bruce.wayne@wayne.example', { admitted: false })
    const pending = await createIdentity('clark.kent@wayne.example', { admitted: false })
    const now = new Date().toISOString()
    await db
      .table('account_admissions')
      .insert({ user_id: pending, requested_at: now, created_at: now, updated_at: now })

    admitIdentity(databasePath, 'bruce.wayne@wayne.example')
    admitIdentity(databasePath, 'clark.kent@wayne.example')

    for (const userId of [fresh, pending]) {
      await dbAssert.assertHas('account_admissions', {
        user_id: userId,
        invitation_source: 'operator',
        approval_status: 'approved',
        approval_actor_kind: 'operator',
        approval_actor_id: null,
      })
    }
  })
})
