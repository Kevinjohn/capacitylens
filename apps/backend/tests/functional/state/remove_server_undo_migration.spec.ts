import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { replaceWithSeed } from '#tests/helpers/state_fixture'
import RemoveServerUndoMigration from '#database/migrations/1791763241000_remove_server_undo_and_soft_deletes'

test.group('remove server undo and soft-deletes migration', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await db.from('account_member_resources').delete()
    await replaceWithSeed()
  })

  test('purges soft-deleted rows without resurrecting them and drops retired schema cleanly', async ({
    assert,
    db: dbAssert,
  }) => {
    const migration = new RemoveServerUndoMigration(
      db.connection(),
      '1791763241000_remove_server_undo_and_soft_deletes'
    )
    const companies = await db.from('companies').select('id').limit(1)
    const companyId = String(companies[0].id)
    const resources = await db
      .from('resources')
      .where('company_id', companyId)
      .select('id')
      .limit(1)
    const resourceId = String(resources[0].id)
    const activities = await db
      .from('activities')
      .where('company_id', companyId)
      .select('id')
      .limit(1)
    const activityId = String(activities[0].id)
    const projects = await db.from('projects').where('company_id', companyId).select('id').limit(1)
    const projectId = String(projects[0].id)

    // Roll back only the cleanup migration to simulate an existing pre-upgrade SQLite database.
    await migration.execDown()

    try {
      const now = '2026-06-01T12:00:00.000Z'
      await db.table('users').insert({
        id: 'u-upgrade-test',
        email: 'upgrade-test@wayne.example',
        password: 'hashed-password',
        display_name: 'Bruce Wayne',
        created_at: now,
        updated_at: now,
      })
      const [sessionId] = await db.table('account_sessions').insert({
        user_id: 'u-upgrade-test',
        handle_hash: 'a'.repeat(64),
        last_seen_at: now,
        expires_at: '2027-06-01T12:00:00.000Z',
        created_at: now,
      })
      await db.table('deleted_batches').insert({
        id: 'batch-1',
        company_id: companyId,
        actor_id: 'u-upgrade-test',
        account_session_id: sessionId,
        mutation_id: 'mut-deleted-1',
        created_at: now,
        consumed_at: null,
      })
      await db.table('deleted_rows').insert({
        deleted_batch_id: 'batch-1',
        entity: 'allocations',
        row_id: 'alloc-soft-deleted',
        row_json: '{}',
      })
      await db.table('planning_histories').insert({
        company_id: companyId,
        account_session_id: sessionId,
        actor_id: 'u-upgrade-test',
        history_id: 'hist-1',
        revision: 1,
        entries_json: '[]',
      })

      // Insert one live row and one soft-deleted row into every formerly-retained table.
      await db.table('disciplines').insert([
        {
          id: 'disc-live',
          company_id: companyId,
          name: 'Live Discipline',
          sort_order: 99,
          created_at: now,
          updated_at: now,
          deleted_at: null,
          deleted_batch_id: null,
        },
        {
          id: 'disc-soft-deleted',
          company_id: companyId,
          name: 'Deleted Discipline',
          sort_order: 100,
          created_at: now,
          updated_at: now,
          deleted_at: now,
          deleted_batch_id: 'batch-1',
        },
      ])
      await db.table('phases').insert([
        {
          id: 'phase-live',
          company_id: companyId,
          project_id: projectId,
          name: 'Live Phase',
          created_at: now,
          updated_at: now,
          deleted_at: null,
          deleted_batch_id: null,
        },
        {
          id: 'phase-soft-deleted',
          company_id: companyId,
          project_id: projectId,
          name: 'Deleted Phase',
          created_at: now,
          updated_at: now,
          deleted_at: now,
          deleted_batch_id: 'batch-1',
        },
      ])
      await db.table('closures').insert([
        {
          id: 'closure-live',
          company_id: companyId,
          name: 'Live Closure',
          start_date: '2026-12-25',
          end_date: '2026-12-25',
          created_at: now,
          updated_at: now,
          deleted_at: null,
          deleted_batch_id: null,
        },
        {
          id: 'closure-soft-deleted',
          company_id: companyId,
          name: 'Deleted Closure',
          start_date: '2026-12-26',
          end_date: '2026-12-26',
          created_at: now,
          updated_at: now,
          deleted_at: now,
          deleted_batch_id: 'batch-1',
        },
      ])
      await db.table('time_off').insert([
        {
          id: 'to-live',
          company_id: companyId,
          resource_id: resourceId,
          type: 'holiday',
          start_date: '2026-08-03',
          end_date: '2026-08-03',
          note: null,
          created_at: now,
          updated_at: now,
          deleted_at: null,
          deleted_batch_id: null,
        },
        {
          id: 'to-soft-deleted',
          company_id: companyId,
          resource_id: resourceId,
          type: 'holiday',
          start_date: '2026-08-04',
          end_date: '2026-08-04',
          note: null,
          created_at: now,
          updated_at: now,
          deleted_at: now,
          deleted_batch_id: 'batch-1',
        },
      ])
      await db.table('allocations').insert([
        {
          id: 'alloc-live',
          company_id: companyId,
          resource_id: resourceId,
          activity_id: activityId,
          project_id: null,
          start_date: '2026-08-10',
          end_date: '2026-08-10',
          hours_per_day: 4,
          status: 'confirmed',
          note: null,
          task: null,
          ignore_working_days: false,
          series_id: null,
          created_at: now,
          updated_at: now,
          deleted_at: null,
          deleted_batch_id: null,
        },
        {
          id: 'alloc-soft-deleted',
          company_id: companyId,
          resource_id: resourceId,
          activity_id: activityId,
          project_id: null,
          start_date: '2026-08-11',
          end_date: '2026-08-11',
          hours_per_day: 4,
          status: 'confirmed',
          note: null,
          task: null,
          ignore_working_days: false,
          series_id: null,
          created_at: now,
          updated_at: now,
          deleted_at: now,
          deleted_batch_id: 'batch-1',
        },
      ])

      // Now run the forward upgrade migration.
      const upgrade = new RemoveServerUndoMigration(
        db.connection(),
        '1791763241000_remove_server_undo_and_soft_deletes'
      )
      await upgrade.execUp()

      // Live rows survive; soft-deleted rows are permanently purged.
      await dbAssert.assertHas('disciplines', { id: 'disc-live' })
      await dbAssert.assertMissing('disciplines', { id: 'disc-soft-deleted' })
      await dbAssert.assertHas('phases', { id: 'phase-live' })
      await dbAssert.assertMissing('phases', { id: 'phase-soft-deleted' })
      await dbAssert.assertHas('closures', { id: 'closure-live' })
      await dbAssert.assertMissing('closures', { id: 'closure-soft-deleted' })
      await dbAssert.assertHas('time_off', { id: 'to-live' })
      await dbAssert.assertMissing('time_off', { id: 'to-soft-deleted' })
      await dbAssert.assertHas('allocations', { id: 'alloc-live' })
      await dbAssert.assertMissing('allocations', { id: 'alloc-soft-deleted' })

      // Retired tables and columns are gone.
      const tableRows = await db.from('sqlite_master').select('name').where('type', 'table')
      const tables = tableRows.map((row) => String(row.name))
      assert.notInclude(tables, 'deleted_batches')
      assert.notInclude(tables, 'deleted_rows')
      assert.notInclude(tables, 'planning_histories')

      for (const table of ['allocations', 'time_off', 'closures', 'phases', 'disciplines']) {
        const pragmaRows = (await db.rawQuery(`PRAGMA table_info(${table})`)) as Array<{
          name: string
        }>
        const columns = pragmaRows.map((row) => row.name)
        assert.notInclude(columns, 'deleted_at')
        assert.notInclude(columns, 'deleted_batch_id')
      }
      const mutationPragmaRows = (await db.rawQuery(
        'PRAGMA table_info(planning_mutations)'
      )) as Array<{ name: string }>
      const mutationColumns = mutationPragmaRows.map((row) => row.name)
      assert.notInclude(mutationColumns, 'restoration_group_id')
      assert.notInclude(mutationColumns, 'origin_session_id')
    } finally {
      // Restore fresh migrated state for any subsequent tests.
      await freshDatabase()
    }
  })
})
