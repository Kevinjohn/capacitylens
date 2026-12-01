import { MembershipFactory } from '#database/factories/membership_factory'
import { randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import db from '@adonisjs/lucid/services/db'
import { readState } from '#tests/helpers/state_fixture'
import {
  companyId,
  configureAuth,
  resetPlanningFixture,
  signIn,
  signInAgain,
} from '#tests/helpers/planning/functional_helpers'
import {
  deleteOne,
  restore,
  createAllocations,
  stored,
  currentRevision,
  markers,
  planningAudit,
  restorationBatch,
  consumedAt,
} from '#tests/helpers/planning/restoration_helpers'
import { withSessionCookie } from '#tests/helpers/authenticated_data_fixture'
import { firstError } from '#tests/helpers/http_errors'

test.group('session-bound allocation restoration', (suite) => {
  suite.setup(() => freshDatabase())
  suite.each.setup(async () => {
    await resetPlanningFixture()
  })

  test('another session, actor or company cannot restore and the group stays usable', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const owner = await signIn(client)
    const [id] = await createAllocations(client, owner.cookie, 1)
    const deleted = await deleteOne(client, owner.cookie, id!, 1)
    deleted.assertStatus(200)
    const groupId = deleted.body().data.restoration.replacementGroupId
    const editor = await signIn(client, 'editor')
    const otherSession = await signInAgain(client, owner.email)
    await MembershipFactory.merge({ scopeId: 'a-loft', userId: owner.userId }).create()
    const loftRevision = await currentRevision(client, owner.cookie, 'a-loft')
    const loftBefore = await readState('a-loft', true)
    const studioBefore = await readState(companyId, true)
    const attempts = [
      await restore(client, editor.cookie, groupId, 2),
      await restore(client, otherSession, groupId, 2),
      await restore(client, owner.cookie, groupId, loftRevision, undefined, 'a-loft'),
    ]
    for (const refused of attempts) {
      refused.assertStatus(403)
      assert.equal(firstError(refused).code, 'E_AUTHORIZATION_DENIED')
    }
    assert.deepEqual(await readState(companyId, true), studioBefore)
    assert.deepEqual(await readState('a-loft', true), loftBefore)
    assert.isNull(await consumedAt(groupId))
    assert.equal(await currentRevision(client, owner.cookie), 2)
    assert.equal(await currentRevision(client, owner.cookie, 'a-loft'), loftRevision)
    assert.lengthOf(
      await db.from('planning_mutations').whereIn('company_id', [companyId, 'a-loft']),
      2
    )
    const restored = await restore(client, owner.cookie, groupId, 2)
    restored.assertStatus(200)
    assert.isDefined(await stored(id!))
  })

  test('signing out removes its groups; a later session is refused the old handle', async ({
    client,
    assert,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const owner = await signIn(client)
    const [id] = await createAllocations(client, owner.cookie, 1)
    const deleted = await deleteOne(client, owner.cookie, id!, 1)
    deleted.assertStatus(200)
    const groupId = deleted.body().data.restoration.replacementGroupId
    assert.exists(await restorationBatch(groupId))
    const signedOut = await withSessionCookie(
      client.visit('api.session.destroy'),
      owner.cookie
    ).send()
    signedOut.assertStatus(200)
    assert.notExists(await restorationBatch(groupId))
    await dbAssert.assertMissing('deleted_rows', { deleted_batch_id: groupId })
    const invalidated = await restore(client, owner.cookie, groupId, 2)
    invalidated.assertStatus(401)
    const later = await signInAgain(client, owner.email)
    const revision = await currentRevision(client, later)
    const before = await readState(companyId, true)
    const refused = await restore(client, later, groupId, revision)
    refused.assertStatus(403)
    assert.equal(firstError(refused).code, 'E_AUTHORIZATION_DENIED')
    assert.deepEqual(await readState(companyId, true), before)
    assert.isUndefined(await stored(id!))
  })

  test('late duplicates of a delete and a restore never re-apply', async ({
    client,
    assert,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const owner = await signIn(client)
    const [id] = await createAllocations(client, owner.cookie, 1)
    const deleteId = randomUUID()
    const deleted = await deleteOne(client, owner.cookie, id!, 1, deleteId)
    deleted.assertStatus(200)
    const groupId = deleted.body().data.restoration.replacementGroupId

    const lateDelete = await deleteOne(client, owner.cookie, id!, 1, deleteId)
    lateDelete.assertStatus(409)
    assert.equal(firstError(lateDelete).code, 'E_MUTATION_ID_REUSED')
    await dbAssert.assertCount('deleted_batches', 1)

    const restoreId = randomUUID()
    const restored = await restore(client, owner.cookie, groupId, 2, restoreId)
    restored.assertStatus(200)
    const lateRestore = await restore(client, owner.cookie, groupId, 2, restoreId)
    lateRestore.assertStatus(409)
    assert.equal(firstError(lateRestore).code, 'E_MUTATION_ID_REUSED')
    await dbAssert.assertHas('allocations', { id: id! }, 1)
    assert.equal(await currentRevision(client, owner.cookie), 3)
    assert.lengthOf(await markers(), 3)
    assert.lengthOf(await planningAudit(), 3)
  })
})
