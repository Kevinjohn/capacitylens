import { test } from '@japa/runner'
import { existsSync } from 'node:fs'
import MainSeeder from '#database/seeders/main_seeder'
import { operatorFixture } from '#tests/helpers/operator_command_helpers'

test.group('main seeder', () => {
  test('the example data seeder runs only in development and test', ({ assert }) => {
    assert.sameMembers(MainSeeder.environment, ['development', 'test'])
  })

  test('db:seed preserves existing product changes and audit history', ({ assert }) => {
    const fixture = operatorFixture()
    try {
      assert.equal(fixture.command(['app:upgrade']).status, 0)
      const first = fixture.command(['db:seed'])
      assert.equal(first.status, 0, first.output)
      const database = fixture.inspect()
      const company = database.prepare('SELECT id FROM companies ORDER BY id LIMIT 1').get() as {
        id: string
      }
      const now = new Date().toISOString()
      database
        .prepare('UPDATE companies SET name = ? WHERE id = ?')
        .run('Wayne Operations', company.id)
      database
        .prepare(
          'INSERT INTO audit_events (recorded_at,action,outcome,source,actor_kind,scope_type,scope_id,metadata) VALUES (?,?,?,?,?,?,?,?)'
        )
        .run(
          now,
          'operator.note',
          'succeeded',
          'capacitylens',
          'operator',
          'company',
          company.id,
          JSON.stringify({ legacyId: 'seed-survival' })
        )
      const readRows = (source: ReturnType<typeof fixture.inspect>) =>
        Object.fromEntries(
          [
            'companies',
            'clients',
            'disciplines',
            'projects',
            'phases',
            'resources',
            'activities',
            'allocations',
            'time_off',
            'closures',
          ].map((table) => [table, source.prepare(`SELECT * FROM ${table} ORDER BY id`).all()])
        )
      const before = readRows(database)
      database.close()
      const second = fixture.command(['db:seed'])
      assert.equal(second.status, 0, second.output)
      const after = fixture.inspect()
      assert.equal(
        (
          after.prepare('SELECT name FROM companies WHERE id = ?').get(company.id) as {
            name: string
          }
        ).name,
        'Wayne Operations'
      )
      assert.equal(
        (
          after
            .prepare(
              "SELECT COUNT(*) AS count FROM audit_events WHERE json_extract(metadata, '$.legacyId') = ?"
            )
            .get('seed-survival') as { count: number }
        ).count,
        1
      )
      assert.deepEqual(readRows(after), before)
      after.close()
      assert.isTrue(existsSync(fixture.databasePath))
    } finally {
      fixture.cleanup()
    }
  })
})
