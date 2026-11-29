import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { readState } from '#tests/helpers/state_fixture'
import {
  companyId,
  configureAuth,
  loginAsMember,
  newAllocation,
  resetPlanningFixture,
} from '#tests/helpers/planning/functional_helpers'
import { mutate, replyBody } from '#tests/helpers/planning/mutations'
import db from '@adonisjs/lucid/services/db'

test.group('planning mutation reads', (group) => {
  type Row = Record<string, unknown>

  /** Every row the commit's `select *` reads returned from `table`, while `run` sends its request. */
  async function captureRowsRead(
    table: 'allocations' | 'time_off',
    run: () => Promise<{ assertStatus(status: number): void }>
  ) {
    const rows: Row[] = []
    const record = (response: unknown, query: { sql?: unknown }) => {
      if (
        typeof query.sql === 'string' &&
        new RegExp(`^select \\* from [\`"]${table}[\`"]`).test(query.sql) &&
        Array.isArray(response)
      ) {
        rows.push(...(response as Row[]))
      }
    }
    const clients = new Set([db.connection().getReadClient(), db.connection().getWriteClient()])
    for (const knex of clients) knex.on('query-response', record)
    try {
      const response = await run()
      response.assertStatus(200)
    } finally {
      for (const knex of clients) knex.off('query-response', record)
    }
    return rows
  }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetPlanningFixture()
  })

  test('an allocation update reads only the allocations and time off of its resource', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const state = await readState(companyId, true)
    const target = state.allocations.find((row) => row.id === 'a-tyler-1')!
    const own = state.allocations.filter((row) => row.resourceId === target.resourceId)
    assert.isAbove(state.allocations.length, own.length)
    const intent = { operation: 'allocation.update', id: target.id, changes: { hoursPerDay: 6 } }

    const allocations = await captureRowsRead('allocations', () =>
      mutate(client, cookie, 0, intent)
    )
    // In the order a whole-company read returns them.
    assert.deepEqual(
      allocations.map((row) => row.id),
      own.map((row) => row.id)
    )
    const timeOff = await captureRowsRead('time_off', () =>
      mutate(client, cookie, 1, { ...intent, changes: { hoursPerDay: 5 } })
    )
    assert.isNotEmpty(timeOff)
    assert.deepEqual(
      timeOff.map((row) => row.id),
      state.timeOff.filter((row) => row.resourceId === target.resourceId).map((row) => row.id)
    )
  })

  test('a time-off change reads no allocation and only its own time off', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const { timeOff: entries } = await readState(companyId, true)
    const [entry] = entries
    const intent = { operation: 'timeOff.update', id: entry!.id, changes: { note: 'Moved' } }

    const allocations = await captureRowsRead('allocations', () =>
      mutate(client, cookie, 0, intent)
    )
    assert.deepEqual(allocations, [])
    const timeOff = await captureRowsRead('time_off', () =>
      mutate(client, cookie, 1, { ...intent, changes: { note: 'Moved again' } })
    )
    assert.deepEqual(
      timeOff.map((row) => row.id),
      [entry!.id]
    )
  })

  test('a later-occurrences delete reaches an occurrence moved to another resource', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const state = await readState(companyId, true)
    const first = { ...newAllocation(state), startDate: '2026-11-02', endDate: '2026-11-02' }
    const other = state.resources.find(
      (row) => row.kind === 'person' && !row.archivedAt && row.id !== first.resourceId
    )!
    const repeated = await mutate(client, cookie, 0, {
      operation: 'allocation.createGroup',
      allocation: first,
      repeat: { pattern: { kind: 'weeks', interval: 1 }, until: '2026-11-23' },
    })
    repeated.assertStatus(200)
    const created = await readState(companyId, true)
    const series = created.allocations
      .filter((row) => row.seriesId !== null && row.resourceId === first.resourceId)
      .filter((row) => row.startDate >= first.startDate)
      .sort((left, right) => left.startDate.localeCompare(right.startDate))
    assert.lengthOf(series, 4)
    const [, second, third, fourth] = series
    const moved = await mutate(client, cookie, 1, {
      operation: 'allocation.reassign',
      id: third!.id,
      resourceId: other.id,
      startDate: third!.startDate,
      endDate: third!.endDate,
    })
    moved.assertStatus(200)

    const deleted = await mutate(client, cookie, 2, {
      operation: 'allocation.delete',
      id: second!.id,
      scope: 'future',
    })
    deleted.assertStatus(200)
    assert.equal(replyBody(deleted).revision, 3)
    const after = await readState(companyId, true)
    const remaining = after.allocations.map((row) => row.id)
    assert.include(remaining, first.id)
    for (const row of [second, third, fourth]) assert.notInclude(remaining, row!.id)
  })

  test('a catalogue archive still reads every allocation of the company', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const state = await readState(companyId, true)
    const project = state.projects.find((row) => !row.archivedAt)!
    const intent = {
      operation: 'catalogue.archive',
      entity: { entity: 'projects', id: project.id },
    }

    const allocations = await captureRowsRead('allocations', () =>
      mutate(client, cookie, 0, intent)
    )
    assert.sameMembers(
      allocations.map((row) => row.id),
      state.allocations.map((row) => row.id)
    )
  })
})
