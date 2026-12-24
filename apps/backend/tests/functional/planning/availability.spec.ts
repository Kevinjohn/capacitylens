import { randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { readState } from '#tests/helpers/state_fixture'
import {
  companyId,
  configureAuth,
  newAllocation,
  resetPlanningFixture,
  loginAsMember,
  validationSentence,
} from '#tests/helpers/planning/functional_helpers'
import { mutate } from '#tests/helpers/planning/mutations'

test.group('typed resource availability', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetPlanningFixture()
  })

  test('keeps a retained allocation editable after a later resource boundary', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const before = await readState(companyId, true)
    const allocation = before.allocations[0]!
    const boundary = await mutate(client, cookie, {
      operation: 'resource.update',
      id: allocation.resourceId,
      changes: { firstAvailableDate: '2027-01-01' },
    })
    boundary.assertStatus(200)
    assert.isTrue(allocation.endDate < '2027-01-01')

    const edit = await mutate(client, cookie, {
      operation: 'allocation.update',
      id: allocation.id,
      changes: { note: 'Keep context' },
    })
    edit.assertStatus(200)
    const afterEdit = await readState(companyId, true)
    const saved = afterEdit.allocations.find((row) => row.id === allocation.id)!
    assert.equal(saved.note, 'Keep context')
    assert.equal(saved.startDate, allocation.startDate)
    assert.equal(saved.endDate, allocation.endDate)
  })

  test('uses company working days unless an allocation includes non-working days', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const data = await readState(companyId, true)
    const resourceId = newAllocation(data).resourceId
    const calendar = await mutate(client, cookie, {
      operation: 'settings.update',
      changes: { workingDays: [1, 2, 3, 4] },
    })
    calendar.assertStatus(200)
    const bounded = await mutate(client, cookie, {
      operation: 'resource.update',
      id: resourceId,
      changes: { lastAvailableDate: '2026-06-04' },
    })
    bounded.assertStatus(200)
    const candidate = {
      ...newAllocation(data),
      resourceId,
      startDate: '2026-06-04',
      endDate: '2026-06-05',
    }
    const ordinary = await mutate(client, cookie, {
      operation: 'allocation.create',
      allocation: candidate,
    })
    ordinary.assertStatus(200)
    const inclusive = await mutate(client, cookie, {
      operation: 'allocation.create',
      allocation: { ...candidate, id: randomUUID(), ignoreWorkingDays: true },
    })
    inclusive.assertStatus(422)
    assert.isString(validationSentence(inclusive))
    const after = await readState(companyId, true)
    assert.isDefined(after.allocations.find((row) => row.id === candidate.id))
    assert.isUndefined(
      after.allocations.find(
        (row) =>
          row.id !== candidate.id &&
          row.startDate === candidate.startDate &&
          row.resourceId === resourceId
      )
    )
  })

  test('rolls back an allocation group when an occurrence exceeds availability', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const data = await readState(companyId, true)
    const resourceId = newAllocation(data).resourceId
    const bounded = await mutate(client, cookie, {
      operation: 'resource.update',
      id: resourceId,
      changes: { lastAvailableDate: '2026-06-01' },
    })
    bounded.assertStatus(200)
    const before = await readState(companyId, true)
    const inside = {
      ...newAllocation(data),
      resourceId,
      startDate: '2026-06-01',
      endDate: '2026-06-01',
    }
    const refused = await mutate(client, cookie, {
      operation: 'allocation.createGroup',
      allocation: inside,
      repeat: { pattern: { kind: 'weeks', interval: 1 }, until: '2026-06-08' },
    })
    refused.assertStatus(422)
    assert.isString(validationSentence(refused))
    assert.deepEqual(await readState(companyId, true), before)
  })
})
