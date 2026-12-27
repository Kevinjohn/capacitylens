import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { errors, forScopeQuery } from '@kevinjohn/adonisjs-lucid-scoped-models'
import { GettingStartedService } from '#services/getting_started_service'
import { StateRepositoryService } from '#services/state_repository_service'
import InvariantViolationException from '#exceptions/invariant_violation_exception'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { clearIdentities, createUser } from '#tests/helpers/identities'
import { createFixtureCompanyForOwner, signedInAs } from '#tests/helpers/authenticated_data_fixture'
import { MembershipFactory } from '#database/factories/membership_factory'

test.group('planning getting-started summary and per-user orientation dismissal', (group) => {
  group.each.setup(async () => {
    await freshDatabase()
    await clearIdentities()
  })

  test('includes gettingStarted and orientationDismissed on full planning reads', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'bruce@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Bruce Wayne',
    })
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises')

    const initial = await client.visit('api.planning.show', { companyId }).loginAs(owner)
    initial.assertStatus(200)
    const body = initial.body().data
    assert.equal(body.orientationDismissed, false)
    if (body.content !== 'full' || !body.gettingStarted) {
      throw new Error('Expected a full planning read with gettingStarted')
    }
    assert.equal(body.gettingStarted.dismissed, false)
    assert.isObject(body.gettingStarted.steps)

    const dismissed = await signedInAs(
      client.visit('api.getting_started.update', { companyId }).json({ dismissed: true }),
      owner
    ).send()
    dismissed.assertStatus(200)

    const after = await client.visit('api.planning.show', { companyId }).loginAs(owner)
    after.assertStatus(200)
    const afterBody = after.body().data
    if (afterBody.content !== 'full' || !afterBody.gettingStarted) {
      throw new Error('Expected a full planning read with gettingStarted after dismissal')
    }
    assert.equal(afterBody.gettingStarted.dismissed, true)
  })

  test('persists product orientation dismissal per user and company including viewers', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'diana@themyscira.example',
      password: 'Amazon-Pass-2026!',
      name: 'Diana Prince',
    })
    const viewer = await createUser({
      email: 'barry@central.example',
      password: 'Flash-Pass-2026!',
      name: 'Barry Allen',
    })
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Justice League')
    const otherCompanyId = await createFixtureCompanyForOwner(viewer.id, 'The Flash')
    await db.transaction(async (trx) => {
      await MembershipFactory.client(trx)
        .merge({ userId: viewer.id, scopeId: companyId, role: 'viewer' })
        .create()
    })

    const dismiss = await signedInAs(
      client.visit('api.product_orientation.update', { companyId }).json({ dismissed: true }),
      viewer
    ).send()
    dismiss.assertStatus(200)
    assert.deepEqual(dismiss.body().data, { dismissed: true })

    const viewerRead = await client.visit('api.planning.show', { companyId }).loginAs(viewer)
    viewerRead.assertStatus(200)
    assert.equal(viewerRead.body().data.orientationDismissed, true)

    const ownerRead = await client.visit('api.planning.show', { companyId }).loginAs(owner)
    ownerRead.assertStatus(200)
    assert.equal(ownerRead.body().data.orientationDismissed, false)

    const otherRead = await client
      .visit('api.planning.show', { companyId: otherCompanyId })
      .loginAs(viewer)
    otherRead.assertStatus(200)
    assert.equal(otherRead.body().data.orientationDismissed, false)
  })

  test('dismissal reads and inserts refuse invalid company keys', async ({ assert }) => {
    const service = new GettingStartedService(new StateRepositoryService())
    const now = new Date().toISOString()
    await db.transaction(async (trx) => {
      for (const id of ['', ' ', 'x'.repeat(256)]) {
        await assert.rejects(
          () => service.isGettingStartedDismissed(trx, id),
          errors.E_SCOPED_MODEL_INVALID_SCOPE
        )
        await assert.rejects(
          () => service.isOrientationDismissed(trx, id, 'viewer'),
          errors.E_SCOPED_MODEL_INVALID_SCOPE
        )
        await assert.rejects(
          () => service.dismissGettingStarted(trx, id, now),
          InvariantViolationException
        )
        await assert.rejects(
          () => service.dismissOrientation(trx, id, 'viewer', now),
          InvariantViolationException
        )
      }
    })
  })

  test('raw dismissal reads keep OR conditions inside the company and use the caller transaction', async ({
    assert,
  }) => {
    const owner = await createUser({
      email: 'diana@themyscira.example',
      password: 'Amazon-Pass-2026!',
      name: 'Diana Prince',
    })
    // Company scope keys can be longer than the 128-character planning entity limit.
    const first = await createFixtureCompanyForOwner(owner.id, 'Justice League', 'a'.repeat(254))
    const other = await createFixtureCompanyForOwner(owner.id, 'Themyscira')
    const service = new GettingStartedService(new StateRepositoryService())
    const trx = await db.transaction()
    try {
      for (const companyId of [first, other]) {
        await service.dismissGettingStarted(trx, companyId, new Date().toISOString())
        assert.isTrue(await service.isGettingStartedDismissed(trx, companyId))
        await service.dismissOrientation(trx, companyId, owner.id, new Date().toISOString())
        assert.isTrue(await service.isOrientationDismissed(trx, companyId, owner.id))
      }
      const rows = await forScopeQuery(trx, {
        table: 'company_getting_started_dismissals',
        column: 'company_id',
        scopeId: first,
      })
        .select('company_id')
        .where('id', 'no-such-dismissal')
        .orWhere('company_id', other)
      assert.deepEqual(rows, [])
    } finally {
      await trx.rollback()
    }
    assert.isFalse(
      await db.transaction((client) => service.isGettingStartedDismissed(client, first))
    )
  })

  test('reports gettingStartedDismissed on unchanged planning reads and null under view-as', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'clark@dailyplanet.example',
      password: 'Planet-Pass-2026!',
      name: 'Clark Kent',
    })
    const editor = await createUser({
      email: 'lois@dailyplanet.example',
      password: 'Lane-Pass-2026!',
      name: 'Lois Lane',
    })
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Daily Planet')
    await db.transaction(async (trx) => {
      await MembershipFactory.client(trx)
        .merge({ userId: editor.id, scopeId: companyId, role: 'editor' })
        .create()
    })

    const initial = await client.visit('api.planning.show', { companyId }).loginAs(owner)
    initial.assertStatus(200)
    const initialBody = initial.body().data
    assert.equal(initialBody.content, 'full')
    assert.equal(initialBody.gettingStartedDismissed, false)
    const revision = Number(initialBody.revision)

    const beforeDismiss = await client
      .visit('api.planning.show', { companyId })
      .qs({ ifRevision: revision })
      .loginAs(owner)
    beforeDismiss.assertStatus(200)
    assert.equal(beforeDismiss.body().data.content, 'unchanged')
    assert.equal(beforeDismiss.body().data.gettingStartedDismissed, false)

    const dismissed = await signedInAs(
      client.visit('api.getting_started.update', { companyId }).json({ dismissed: true }),
      owner
    ).send()
    dismissed.assertStatus(200)

    const afterDismiss = await client
      .visit('api.planning.show', { companyId })
      .qs({ ifRevision: revision })
      .loginAs(owner)
    afterDismiss.assertStatus(200)
    assert.equal(afterDismiss.body().data.content, 'unchanged')
    assert.equal(afterDismiss.body().data.revision, revision)
    assert.equal(afterDismiss.body().data.gettingStartedDismissed, true)

    const startViewAs = await signedInAs(
      client.visit('api.masquerade.store', { companyId }).json({ targetUserId: editor.id }),
      owner
    ).send()
    startViewAs.assertStatus(200)
    const viewAsToken = String(startViewAs.body().data.masqueradeToken)

    const masqueradeUnchanged = await client
      .visit('api.planning.show', { companyId })
      .qs({ ifRevision: revision })
      .header('X-Masquerade-Context', viewAsToken)
      .loginAs(owner)
    masqueradeUnchanged.assertStatus(200)
    assert.equal(masqueradeUnchanged.body().data.content, 'unchanged')
    assert.isNull(masqueradeUnchanged.body().data.gettingStartedDismissed)
  })
})
