import { randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { readState } from '#tests/helpers/state_fixture'
import type { AppData } from '@capacitylens/shared/types/entities'
import {
  companyId,
  configureAuth,
  newAllocation,
  resetPlanningFixture,
  loginAsMember,
} from '#tests/helpers/planning/functional_helpers'
import { mutationInput, otherCompanyId } from '#tests/helpers/planning/mutations'
import { signedInAs } from '#tests/helpers/authenticated_data_fixture'

test.group('typed bulk writer company isolation', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetPlanningFixture()
  })

  for (const scenario of [
    {
      name: 'allocation create-group',
      intent: (data: AppData) => ({
        operation: 'allocation.createGroup',
        allocation: newAllocation(data),
        repeat: { pattern: { kind: 'weeks', interval: 1 }, until: '2026-11-09' },
      }),
    },
    {
      name: 'allocation restore-group',
      intent: (data: AppData) => ({
        operation: 'allocation.restoreGroup',
        allocations: [newAllocation(data)],
      }),
    },
    {
      name: 'allocation delete-group',
      intent: (data: AppData) => ({
        operation: 'allocation.deleteGroup',
        ids: [data.allocations[0]!.id],
      }),
    },
    {
      name: 'time-off delete-group',
      intent: (data: AppData) => ({
        operation: 'timeOff.deleteGroup',
        ids: [data.timeOff[0]!.id],
      }),
    },
    {
      name: 'time-off repeat',
      intent: (data: AppData) => ({
        operation: 'timeOff.repeat',
        timeOff: {
          id: randomUUID(),
          resourceId: data.timeOff[0]!.resourceId,
          startDate: '2026-11-09',
          endDate: '2026-11-09',
          type: 'holiday',
        },
        repeat: { pattern: { kind: 'weeks', interval: 1 }, until: '2026-11-16' },
      }),
    },
  ] as const) {
    test(`${scenario.name} changes only the caller's company`, async ({
      client,
      assert,
      cleanup,
    }) => {
      configureAuth(cleanup)
      const { cookie } = await loginAsMember()
      const beforeOwn = await readState(companyId, true)
      const intent = scenario.intent(beforeOwn)
      const beforeOther = await readState(otherCompanyId, true)
      const own = await signedInAs(
        client.visit('api.planning_mutations.store', { companyId }),
        cookie
      )
        .json(mutationInput(0, intent) as never)
        .send()
      own.assertStatus(200)
      assert.notDeepEqual(await readState(companyId, true), beforeOwn)
      assert.deepEqual(await readState(otherCompanyId, true), beforeOther)

      const foreign = await signedInAs(
        client.visit('api.planning_mutations.store', { companyId: otherCompanyId }),
        cookie
      )
        .json(mutationInput(0, intent) as never)
        .send()
      foreign.assertStatus(403)
      assert.deepEqual(await readState(otherCompanyId, true), beforeOther)
    })
  }
})
