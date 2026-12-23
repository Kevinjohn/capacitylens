import { randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import type User from '#models/user'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { readState } from '#tests/helpers/state_fixture'
import {
  companyId,
  configureAuth,
  loginAsMember,
  newAllocation,
  resetPlanningFixture,
  validationSentence,
} from '#tests/helpers/planning/functional_helpers'
import { mutate, replyBody } from '#tests/helpers/planning/mutations'
import { byStart, omit, restorable, updatedAts } from '#tests/helpers/planning/schedule_rows'

test.group('schedule restore and group deletes', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetPlanningFixture()
  })

  /** A monthly repeat from Thursday 5 November; its second occurrence starts on a Saturday. */
  async function createSeries(client: ApiClient, cookie: User) {
    const allocation = {
      ...newAllocation(await readState(companyId, true)),
      startDate: '2026-11-05',
      endDate: '2026-11-05',
    }
    const created = await mutate(client, cookie, 0, {
      operation: 'allocation.createGroup',
      allocation,
      repeat: { pattern: { kind: 'monthly-date' }, until: '2027-02-05' },
    })
    created.assertStatus(200)
    return readSeries(allocation.id)
  }

  async function readSeries(firstId: string) {
    const { allocations } = await readState(companyId, true)
    const seriesId = allocations.find((row) => row.id === firstId)?.seriesId
    return allocations.filter((row) => seriesId && row.seriesId === seriesId).sort(byStart)
  }

  test('puts back a deleted repeat whole, with an occurrence on a non-working day', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember('editor')
    const series = await createSeries(client, cookie)
    assert.deepEqual(
      series.map((row) => row.startDate),
      ['2026-11-05', '2026-12-05', '2027-01-05', '2027-02-05']
    )
    const deleted = await mutate(client, cookie, 1, {
      operation: 'allocation.deleteGroup',
      ids: series.map((row) => row.id),
      expectedUpdatedAts: updatedAts(series),
    })
    deleted.assertStatus(200)

    // The same row as a new booking is still refused: its start is a Saturday.
    const saturday = restorable(series[1]!)
    const placed = await mutate(client, cookie, 2, {
      operation: 'allocation.create',
      allocation: saturday,
    })
    placed.assertStatus(422)

    const restored = await mutate(client, cookie, 2, {
      operation: 'allocation.restoreGroup',
      allocations: series.map(restorable),
    })
    restored.assertStatus(200)
    const back = await readSeries(series[0]!.id)
    assert.deepEqual(back.map(restorable), series.map(restorable))
  })

  test('puts back none when one row is refused', async ({ client, assert, cleanup }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember('editor')
    const series = await createSeries(client, cookie)
    const [kept, ...rest] = series
    const deleted = await mutate(client, cookie, 1, {
      operation: 'allocation.deleteGroup',
      ids: rest.map((row) => row.id),
    })
    deleted.assertStatus(200)
    const before = await readState(companyId, true)

    // The last row still exists, so the rows before it must not stay either.
    const refused = await mutate(client, cookie, 2, {
      operation: 'allocation.restoreGroup',
      allocations: [...rest, kept!].map(restorable),
    })
    refused.assertStatus(422)
    assert.equal(validationSentence(refused), 'The record already exists.')
    assert.deepEqual(await readState(companyId, true), before)
  })

  test('puts back every entry of a deleted time-off repeat under its own id', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember('editor')
    const { resourceId } = newAllocation(await readState(companyId, true))
    const id = randomUUID()
    const created = await mutate(client, cookie, 0, {
      operation: 'timeOff.repeat',
      timeOff: {
        id,
        resourceId,
        startDate: '2026-11-02',
        endDate: '2026-11-03',
        type: 'holiday',
      },
      repeat: { pattern: { kind: 'weeks', interval: 1 }, until: '2026-11-16' },
    })
    created.assertStatus(200)
    const read = async () => {
      const { timeOff } = await readState(companyId, true)
      return timeOff
        .filter((row) => row.resourceId === resourceId && row.startDate >= '2026-11-02')
        .sort(byStart)
    }
    const entries = await read()
    assert.lengthOf(entries, 3)
    const deleted = await mutate(client, cookie, 1, {
      operation: 'timeOff.deleteGroup',
      ids: entries.map((row) => row.id),
      expectedUpdatedAts: updatedAts(entries),
    })
    deleted.assertStatus(200)
    assert.lengthOf(await read(), 0)

    const restored = await mutate(client, cookie, 2, {
      operation: 'timeOff.restoreGroup',
      // An Editor may not name the note, even empty.
      timeOff: entries.map((row) => omit(restorable(row), ['note'])),
    })
    restored.assertStatus(200)
    const back = await read()
    assert.deepEqual(back.map(restorable), entries.map(restorable))
  })

  test('refuses a whole group delete when a colleague changed any row', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const { cookie: colleague } = await loginAsMember('editor')
    const series = await createSeries(client, cookie)
    const edited = await mutate(client, colleague, 1, {
      operation: 'allocation.update',
      id: series[2]!.id,
      changes: { note: 'Moved the kick-off' },
    })
    edited.assertStatus(200)
    const before = await readState(companyId, true)
    const [first] = series
    const ids = series.map((row) => row.id)
    const unnamed = updatedAts(await readSeries(first!.id))
    delete unnamed[ids[3]!]

    for (const [label, intent] of [
      [
        'the listed rows',
        { operation: 'allocation.deleteGroup', ids, expectedUpdatedAts: updatedAts(series) },
      ],
      [
        'this and later',
        {
          operation: 'allocation.delete',
          id: first!.id,
          scope: 'future',
          expectedUpdatedAts: updatedAts(series),
        },
      ],
      [
        'a later occurrence the page does not name',
        {
          operation: 'allocation.delete',
          id: first!.id,
          scope: 'future',
          expectedUpdatedAts: unnamed,
        },
      ],
    ] as const) {
      const refused = await mutate(client, cookie, 2, intent)
      assert.equal(refused.status(), 409, label)
      assert.equal(replyBody(refused).code, 'E_STALE_REVISION', label)
      assert.deepEqual(await readState(companyId, true), before, label)
    }

    const current = await mutate(client, cookie, 2, {
      operation: 'allocation.delete',
      id: first!.id,
      scope: 'future',
      expectedUpdatedAts: updatedAts(await readSeries(first!.id)),
    })
    current.assertStatus(200)
    assert.lengthOf(await readSeries(first!.id), 0)
  })

  test('takes back a move to someone else when the original start is no longer a working day', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember('editor')
    const state = await readState(companyId, true)
    const allocation = newAllocation(state)
    const other = state.resources.find(
      (row) =>
        row.companyId === companyId &&
        row.kind === 'person' &&
        row.id !== allocation.resourceId &&
        !row.archivedAt
    )!
    const created = await mutate(client, cookie, 0, { operation: 'allocation.create', allocation })
    created.assertStatus(200)
    const drag = (revision: number, resourceId: string) =>
      mutate(client, cookie, revision, {
        operation: 'allocation.reassign',
        id: allocation.id,
        resourceId,
        startDate: allocation.startDate,
        endDate: allocation.endDate,
      })
    const moved = await drag(1, other.id)
    moved.assertStatus(200)
    const closed = await mutate(client, cookie, 2, {
      operation: 'closure.create',
      id: randomUUID(),
      fields: {
        name: 'Founders day',
        startDate: allocation.startDate,
        endDate: allocation.startDate,
      },
    })
    closed.assertStatus(200)

    // Dropping it there anew is refused; taking the move back is not.
    const dropped = await drag(3, allocation.resourceId)
    dropped.assertStatus(422)
    const undone = await mutate(client, cookie, 3, {
      operation: 'allocation.update',
      id: allocation.id,
      changes: {
        resourceId: allocation.resourceId,
        startDate: allocation.startDate,
        endDate: allocation.endDate,
        hoursPerDay: allocation.hoursPerDay,
      },
    })
    undone.assertStatus(200)
    const { allocations } = await readState(companyId, true)
    const saved = allocations.find((row) => row.id === allocation.id)
    assert.equal(saved?.resourceId, allocation.resourceId)
    assert.equal(saved?.startDate, allocation.startDate)
  })
})
