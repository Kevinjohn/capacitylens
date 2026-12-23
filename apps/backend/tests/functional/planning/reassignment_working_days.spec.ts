import type { ApiRequest } from '@japa/api-client'
import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { readState } from '#tests/helpers/state_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import {
  companyId,
  configureAuth,
  newAllocation,
  resetPlanningFixture,
  loginAsMember,
  validationSentence,
} from '#tests/helpers/planning/functional_helpers'
import { mutate, mutationInput, replyBody } from '#tests/helpers/planning/mutations'
import { signedInAs } from '#tests/helpers/authenticated_data_fixture'

test.group('reassignment working-day override', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetPlanningFixture()
  })

  test('the override permits reassignment on a non-working day but never bypasses availability or the new-booking start rule', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const data = await readState(companyId, true)
    const allocation = data.allocations.find((row) => row.resourceId === 'r-pam')!
    await db
      .from('allocations')
      .where('id', allocation.id)
      .update({ start_date: '2026-06-05', end_date: '2026-06-05', ignore_working_days: false })
    const { cookie } = await loginAsMember()
    const patch = (revision: number, changes: Record<string, unknown>) =>
      signedInAs<ApiRequest>(client.visit('api.planning_mutations.store', { companyId }), cookie)
        .json(
          mutationInput(revision, { operation: 'allocation.update', id: allocation.id, changes })
        )
        .send()
    const dragTo = (revision: number, resourceId: string) =>
      mutate(client, cookie, revision, {
        operation: 'allocation.reassign',
        id: allocation.id,
        resourceId,
        startDate: '2026-06-05',
        endDate: '2026-06-05',
      })
    const refused = await dragTo(0, 'r-alex')
    refused.assertStatus(422)
    assert.isString(validationSentence(refused))
    let state = await readState(companyId, true)
    assert.equal(state.allocations.find((row) => row.id === allocation.id)!.resourceId, 'r-pam')

    const override = await patch(0, { ignoreWorkingDays: true })
    override.assertStatus(200)
    const reassigned = await dragTo(1, 'r-alex')
    reassigned.assertStatus(200)
    assert.equal(replyBody(reassigned).revision, 2)
    state = await readState(companyId, true)
    const saved = state.allocations.find((row) => row.id === allocation.id)!
    assert.equal(saved.resourceId, 'r-alex')
    assert.isTrue(saved.ignoreWorkingDays)
    assert.equal(saved.startDate, '2026-06-05')

    const newRow = {
      ...newAllocation(state),
      resourceId: 'r-alex',
      startDate: '2026-06-05',
      endDate: '2026-06-05',
      ignoreWorkingDays: true,
    }
    const newBooking = await signedInAs<ApiRequest>(
      client.visit('api.planning_mutations.store', { companyId }),
      cookie
    )
      .json(mutationInput(2, { operation: 'allocation.create', allocation: newRow }))
      .send()
    newBooking.assertStatus(422)
    assert.isString(validationSentence(newBooking))
    await db.from('resources').where('id', 'r-pam').update({ first_available_date: '2026-06-08' })
    const before = await readState(companyId, true)
    const unavailable = await patch(2, { resourceId: 'r-pam' })
    unavailable.assertStatus(422)
    assert.isString(validationSentence(unavailable))
    assert.deepEqual(await readState(companyId, true), before)
    const canonical = await signedInAs(
      client.visit('api.planning.show', { companyId }),
      cookie
    ).send()
    canonical.assertStatus(200)
    assert.equal(replyBody(canonical).revision, 2)
  })
})
