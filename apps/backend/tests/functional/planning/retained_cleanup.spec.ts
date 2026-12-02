import { createHash, randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { captureMail } from '#tests/helpers/identities'
import {
  configureAuth,
  resetPlanningFixture,
  signIn,
  signInAgain,
} from '#tests/helpers/planning/functional_helpers'
import {
  deleteAllocation,
  deleteExistingAllocation,
  restoreAllocation,
  createActiveAllocation,
} from '#tests/helpers/planning/retained_rows'
import { withSessionCookie } from '#tests/helpers/authenticated_data_fixture'

test.group('retained planning cleanup', (suite) => {
  suite.setup(() => freshDatabase())
  suite.each.setup(async () => {
    await resetPlanningFixture()
  })

  test('sign-out removes only that session’s pending retained rows and keeps its receipt', async ({
    client,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const owner = await signIn(client)
    const first = await deleteAllocation(client, owner.cookie)
    const secondCookie = await signInAgain(client, owner.email)
    const second = await deleteAllocation(client, secondCookie)
    const activeId = await createActiveAllocation(client, owner.cookie)
    const firstMutation = await db
      .from('planning_mutations')
      .where('restoration_group_id', first.groupId)
      .first()

    const signedOut = await withSessionCookie(
      client.visit('api.session.destroy'),
      owner.cookie
    ).send()
    signedOut.assertStatus(200)

    await dbAssert.assertMissing('deleted_batches', { id: first.groupId })
    await dbAssert.assertMissing('deleted_rows', { deleted_batch_id: first.groupId })
    await dbAssert.assertMissing('allocations', { id: first.allocationId })
    await dbAssert.assertHas('deleted_batches', { id: second.groupId })
    await dbAssert.assertHas('allocations', { id: second.allocationId })
    await dbAssert.assertHas('planning_mutations', { mutation_id: firstMutation!.mutation_id })
    await dbAssert.assertHas(
      'allocations',
      { id: activeId, deleted_at: null, deleted_batch_id: null },
      1
    )
  })

  test('sign-out clears a consumed generation and the newer deletion without touching another session', async ({
    client,
    assert,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const owner = await signIn(client)
    const first = await deleteAllocation(client, owner.cookie)
    const undo = await restoreAllocation(client, owner.cookie, first.groupId)
    undo.assertStatus(200)
    const redone = await deleteExistingAllocation(client, owner.cookie, first.allocationId)
    const otherCookie = await signInAgain(client, owner.email)
    const other = await deleteAllocation(client, otherCookie)
    const receipts = await db
      .from('planning_mutations')
      .where('restoration_group_id', first.groupId)
      .select('mutation_id')

    const signedOut = await withSessionCookie(
      client.visit('api.session.destroy'),
      owner.cookie
    ).send()
    signedOut.assertStatus(200)

    await dbAssert.assertMissing('deleted_batches', { id: first.groupId })
    await dbAssert.assertMissing('deleted_batches', { id: redone.groupId })
    await dbAssert.assertMissing('deleted_rows', { deleted_batch_id: first.groupId })
    await dbAssert.assertMissing('deleted_rows', { deleted_batch_id: redone.groupId })
    await dbAssert.assertMissing('allocations', { id: first.allocationId })
    await dbAssert.assertHas('deleted_batches', { id: other.groupId })
    await dbAssert.assertHas('allocations', { id: other.allocationId })
    assert.lengthOf(
      await db.from('planning_mutations').whereIn(
        'mutation_id',
        receipts.map((row) => row.mutation_id)
      ),
      receipts.length
    )
  })

  test('Account Kit expiry pruning removes expired-session retained rows only', async ({
    client,
    assert,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const owner = await signIn(client)
    const expired = await deleteAllocation(client, owner.cookie)
    const liveCookie = await signInAgain(client, owner.email)
    const live = await deleteAllocation(client, liveCookie)
    const activeId = await createActiveAllocation(client, liveCookie)
    const expiredGroup = await db.from('deleted_batches').where('id', expired.groupId).firstOrFail()
    await db
      .from('account_sessions')
      .where('id', expiredGroup!.account_session_id)
      .update({ expires_at: '2000-01-01T00:00:00.000Z' })

    const pruned = await accountKit.maintenance.prune()

    assert.equal(pruned.sessions, 1)
    await dbAssert.assertMissing('deleted_batches', { id: expired.groupId })
    await dbAssert.assertMissing('deleted_rows', { deleted_batch_id: expired.groupId })
    await dbAssert.assertMissing('allocations', { id: expired.allocationId })
    await dbAssert.assertHas('deleted_batches', { id: live.groupId })
    await dbAssert.assertHas('allocations', { id: live.allocationId })
    await dbAssert.assertHas(
      'allocations',
      { id: activeId, deleted_at: null, deleted_batch_id: null },
      1
    )
  })

  test('password change clears pending rows from every session for the identity', async ({
    client,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const owner = await signIn(client)
    const first = await deleteAllocation(client, owner.cookie)
    const secondCookie = await signInAgain(client, owner.email)
    const second = await deleteAllocation(client, secondCookie)
    const activeId = await createActiveAllocation(client, owner.cookie)

    const changed = await withSessionCookie(client.visit('api.password.update'), owner.cookie)
      .json({ currentPassword: 'batman-secret-2026', newPassword: 'another-batman-2026' })
      .send()
    changed.assertStatus(200)

    for (const deletion of [first, second]) {
      await dbAssert.assertMissing('deleted_batches', { id: deletion.groupId })
      await dbAssert.assertMissing('deleted_rows', { deleted_batch_id: deletion.groupId })
      await dbAssert.assertMissing('allocations', { id: deletion.allocationId })
    }
    await dbAssert.assertHas(
      'allocations',
      { id: activeId, deleted_at: null, deleted_batch_id: null },
      1
    )
  })

  test('password reset clears pending rows from every session for the identity', async ({
    client,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    using mail = captureMail()
    const owner = await signIn(client)
    const first = await deleteAllocation(client, owner.cookie)
    const secondCookie = await signInAgain(client, owner.email)
    const second = await deleteAllocation(client, secondCookie)
    const activeId = await createActiveAllocation(client, owner.cookie)

    const requested = await client
      .visit('api.password_reset_requests.store')
      .header('sec-fetch-site', 'same-origin')
      .json({ email: owner.email })
      .send()
    requested.assertStatus(200)
    const token = mail.tokenFor(owner.email)
    const reset = await client
      .visit('api.password_resets.update')
      .header('sec-fetch-site', 'same-origin')
      .json({ token, newPassword: 'another-batman-2026' })
      .send()
    reset.assertStatus(200)

    for (const deletion of [first, second]) {
      await dbAssert.assertMissing('deleted_batches', { id: deletion.groupId })
      await dbAssert.assertMissing('deleted_rows', { deleted_batch_id: deletion.groupId })
      await dbAssert.assertMissing('allocations', { id: deletion.allocationId })
    }
    await dbAssert.assertHas(
      'allocations',
      { id: activeId, deleted_at: null, deleted_batch_id: null },
      1
    )
  })

  test('Kit revoke, revokeOthers and revoke-current clean their own retained rows', async ({
    client,
    assert,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const owner = await signIn(client)
    const current = await deleteAllocation(client, owner.cookie)
    const otherCookie = await signInAgain(client, owner.email)
    const other = await deleteAllocation(client, otherCookie)
    const anotherCookie = await signInAgain(client, owner.email)
    const another = await deleteAllocation(client, anotherCookie)
    const currentGroup = await db.from('deleted_batches').where('id', current.groupId).first()
    const otherGroup = await db.from('deleted_batches').where('id', other.groupId).first()
    const currentHandle = `fixture-session-${randomUUID()}`
    const user = await db.from('users').where('id', owner.userId).first()
    const credentialRevision = user.credentials_changed_at
      ? new Date(user.credentials_changed_at).toISOString()
      : null
    const currentInput = {
      userId: owner.userId,
      revision: credentialRevision,
      sessionHandle: currentHandle,
    }
    await db
      .from('account_sessions')
      .where('id', currentGroup.account_session_id)
      .update({
        handle_hash: createHash('sha256').update(currentHandle).digest('hex'),
      })

    const revokedOther = await accountKit.authentication.sessions.revoke({
      current: currentInput,
      id: otherGroup.account_session_id,
    })
    assert.isFalse(revokedOther.current)
    await dbAssert.assertMissing('deleted_batches', { id: other.groupId })
    await dbAssert.assertMissing('allocations', { id: other.allocationId })
    await dbAssert.assertHas('deleted_batches', { id: current.groupId })
    await dbAssert.assertHas('deleted_batches', { id: another.groupId })

    const revokedOthers = await accountKit.authentication.sessions.revokeOthers({
      current: currentInput,
    })
    assert.equal(revokedOthers.count, 1)
    await dbAssert.assertMissing('deleted_batches', { id: another.groupId })
    await dbAssert.assertMissing('allocations', { id: another.allocationId })
    await dbAssert.assertHas('deleted_batches', { id: current.groupId })

    const revokedCurrent = await accountKit.authentication.sessions.revoke({
      current: currentInput,
      id: currentGroup.account_session_id,
    })
    assert.isTrue(revokedCurrent.current)
    await dbAssert.assertMissing('deleted_batches', { id: current.groupId })
    await dbAssert.assertMissing('allocations', { id: current.allocationId })
  })

  test('identity deletion cascades its sessions and retained rows without clearing another identity', async ({
    client,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const owner = await signIn(client)
    const deletedWithIdentity = await deleteAllocation(client, owner.cookie)
    const editor = await signIn(client, 'editor')
    const retained = await deleteAllocation(client, editor.cookie)
    const ownerActive = await createActiveAllocation(client, editor.cookie)

    await db.from('memberships').where('user_id', owner.userId).delete()

    await db.from('users').where('id', owner.userId).delete()

    await dbAssert.assertMissing('deleted_batches', { id: deletedWithIdentity.groupId })
    await dbAssert.assertMissing('deleted_rows', { deleted_batch_id: deletedWithIdentity.groupId })
    await dbAssert.assertMissing('allocations', { id: deletedWithIdentity.allocationId })
    await dbAssert.assertHas('deleted_batches', { id: retained.groupId })
    await dbAssert.assertHas('allocations', { id: retained.allocationId })
    await dbAssert.assertHas(
      'allocations',
      { id: ownerActive, deleted_at: null, deleted_batch_id: null },
      1
    )
  })
})
