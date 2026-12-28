import { MemberResourceFactory } from '#database/factories/member_resource_factory'
import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { MemberDirectoryService } from '#services/membership/member_directory_service'
import {
  signedInAs,
  createFixtureCompanyForOwner,
  seedDataOwner,
} from '#tests/helpers/authenticated_data_fixture'
import { resetState } from '#tests/helpers/state_fixture'
import { createUser } from '#tests/helpers/identities'
import { firstError } from '#tests/helpers/http_errors'
import { CompanyFactory } from '#database/factories/company_factory'
import { ResourceFactory } from '#database/factories/resource_factory'
import { UserFactory } from '#database/factories/user_factory'
import { DateTime } from 'luxon'

test.group('direct member resource association', (group) => {
  const password = 'batman-secret-2026'

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await db.from('account_member_resources').delete()
    await db.from('account_admissions').delete()
    await db.from('account_invitations').delete()
    await db.from('adonis_sessions').delete()
    await db.from('memberships').delete()
    await db.from('users').delete()
  })

  test('member directory preserves selected link labels, order, nulls and company scope', async ({
    client,
    assert,
  }) => {
    const ownerUser = await createUser({
      email: 'bruce.wayne@wayne.example',
      name: 'Bruce Wayne',
      password,
    })
    const ownerId = ownerUser.id
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', 'a-studio')
    const { id: clarkId } = await createUser({
      email: 'clark.kent@wayne.example',
      name: 'Clark Kent',
      password,
    })
    const { id: dianaId } = await createUser({
      email: 'diana.prince@wayne.example',
      name: 'Diana Prince',
      password,
    })
    const { id: barbaraId } = await createUser({
      email: 'barbara.gordon@wayne.example',
      name: 'Barbara Gordon',
      password,
    })
    const now = new Date().toISOString()
    const orderedAt = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString()
    await MembershipFactory.merge([
      {
        scopeId: 'a-studio',
        userId: clarkId,
        role: 'editor',
        createdAt: orderedAt(1),
      },
      {
        scopeId: 'a-studio',
        userId: dianaId,
        role: 'editor',
        createdAt: orderedAt(2),
      },
      {
        scopeId: 'a-studio',
        userId: barbaraId,
        role: 'editor',
        createdAt: orderedAt(3),
      },
    ]).createMany(3)
    await CompanyFactory.merge({
      id: 'a-loft',
      name: 'Stark Industries',
      color: '#6366f1',
    }).create()
    const archivedAt = now
    await ResourceFactory.merge([
      {
        id: 'r-active',
        companyId: 'a-studio',
        name: 'r-active',
        jobTitle: 'Designer',
        color: '#6366f1',
      },
      {
        id: 'r-archived',
        companyId: 'a-studio',
        name: 'r-archived',
        jobTitle: 'Designer',
        color: '#6366f1',
        archivedAt,
      },
      {
        id: 'r-stark',
        companyId: 'a-loft',
        name: 'r-stark',
        jobTitle: 'Designer',
        color: '#6366f1',
      },
    ]).createMany(3)
    await MemberResourceFactory.merge([
      {
        id: 'link-clark',
        companyId: 'a-studio',
        userId: clarkId,
        resourceId: 'r-active',
        revision: 'rev-clark',
      },
      {
        id: 'link-diana',
        companyId: 'a-studio',
        userId: dianaId,
        resourceId: 'r-archived',
        revision: 'rev-diana',
      },
    ]).createMany(2)
    await MemberResourceFactory.merge({
      id: 'link-stark',
      companyId: 'a-loft',
      userId: dianaId,
      resourceId: 'r-stark',
      revision: 'rev-stark',
    }).create()

    const response = await signedInAs(
      client.visit('api.members.index', { companyId: 'a-studio' }).qs({ status: 'active' }),
      ownerUser
    ).send()
    response.assertStatus(200)
    const members = response.body().data
    assert.deepEqual(
      members.map((member) => member.userId),
      [ownerId, barbaraId, clarkId, dianaId]
    )
    assert.isNull(members[0]!.resourceLink)
    assert.isNull(members[1]!.resourceLink)
    assert.deepEqual(members[2]!.resourceLink, {
      resourceId: 'r-active',
      revision: 'rev-clark',
      resourceName: 'r-active',
      resourceStatus: 'active',
    })
    assert.equal(members[3]!.resourceLink?.resourceStatus, 'archived')
    assert.notInclude(JSON.stringify(members), 'r-stark')

    // The Team read refuses a database holding a second company, so read its directory directly.
    const memberDirectory = await app.container.make(MemberDirectoryService)
    const directory = await db.transaction((trx) =>
      memberDirectory.read(trx, {
        companyId: 'a-studio',
        actor: { actorId: ownerId, role: 'owner' },
      })
    )
    assert.deepEqual(directory.linkedResourceIds, ['r-active', 'r-archived'])
    assert.sameDeepMembers(directory.resourceCandidates, [
      { resourceId: 'r-active', label: 'r-active' },
    ])
    assert.notInclude(JSON.stringify(directory), 'r-stark')

    await db.from('resources').where('id', 'r-active').delete()
    const missing = await signedInAs(
      client.visit('api.members.index', { companyId: 'a-studio' }).qs({ status: 'active' }),
      ownerUser
    ).send()
    missing.assertStatus(200)
    const clark = missing.body().data.find((member) => member.userId === clarkId)
    assert.isNull(clark?.resourceLink?.resourceName)
  })

  test('direct links enforce company, person, occupancy and current-revision constraints', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const ownerUser = await createUser({
      email: 'bruce.wayne@wayne.example',
      name: 'Bruce Wayne',
      password,
    })
    const ownerId = ownerUser.id
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', 'a-studio')
    const now = new Date().toISOString()
    await CompanyFactory.merge({
      id: 'a-loft',
      name: 'Stark Industries',
      color: '#6366f1',
    }).create()
    await ResourceFactory.merge([
      {
        id: 'r-clark',
        companyId: 'a-studio',
        name: 'r-clark',
        jobTitle: 'Designer',
        color: '#6366f1',
      },
      {
        id: 'r-barry',
        companyId: 'a-studio',
        name: 'r-barry',
        jobTitle: 'Designer',
        color: '#6366f1',
      },
      {
        id: 'r-external',
        companyId: 'a-studio',
        name: 'r-external',
        kind: 'external',
        jobTitle: 'Designer',
        color: '#6366f1',
      },
      {
        id: 'r-stark',
        companyId: 'a-loft',
        name: 'r-stark',
        jobTitle: 'Designer',
        color: '#6366f1',
      },
    ]).createMany(4)
    const put = (userId: string, resourceId: string, expectedRevision: string | null) =>
      signedInAs(
        client.visit('api.member_resource_link.update', { companyId: 'a-studio', userId }),
        ownerUser
      )
        .json({ resourceId, expectedRevision })
        .send()
    const outside = await put(ownerId, 'r-stark', null)
    outside.assertStatus(409)
    const wrongKind = await put(ownerId, 'r-external', null)
    wrongKind.assertStatus(409)
    const revisionRowBeforeLink = await db
      .from('company_planning_revisions')
      .where('company_id', 'a-studio')
      .first()
    const revisionBeforeLink = Number(revisionRowBeforeLink?.revision)
    await dbAssert.assertMissing('audit_entries', {
      company_id: 'a-studio',
      operation: 'member-resource.linked',
      entity_id: ownerId,
    })
    const createLinkOperation = () =>
      signedInAs(
        client.visit('api.member_resource_link.update', { companyId: 'a-studio', userId: ownerId }),
        ownerUser
      )
        .headers({
          'x-account-operation-id': 'member-link-command-0001',
          'idempotency-key': 'member-link-idempotency-0001',
        })
        .json({ resourceId: 'r-clark', expectedRevision: null })
        .send()
    const linked = await createLinkOperation()
    linked.assertStatus(200)
    const replayLinked = await createLinkOperation()
    replayLinked.assertStatus(200)
    assert.deepEqual(replayLinked.body().data, linked.body().data)
    const revision = (linked.body().data as { revision: string }).revision
    const revisionRowAfterLink = await db
      .from('company_planning_revisions')
      .where('company_id', 'a-studio')
      .first()
    const revisionAfterLink = Number(revisionRowAfterLink?.revision)
    assert.equal(revisionAfterLink, revisionBeforeLink + 1)
    await dbAssert.assertHas(
      'audit_entries',
      { company_id: 'a-studio', operation: 'member-resource.linked', entity_id: ownerId },
      1
    )
    const repeatLink = () =>
      signedInAs(
        client.visit('api.member_resource_link.update', { companyId: 'a-studio', userId: ownerId }),
        ownerUser
      )
        .headers({
          'x-account-operation-id': 'member-link-noop-command-0001',
          'idempotency-key': 'member-link-noop-idempotency-0001',
        })
        .json({ resourceId: 'r-clark', expectedRevision: revision })
        .send()
    const unchanged = await repeatLink()
    unchanged.assertStatus(200)
    assert.deepEqual(unchanged.body().data, linked.body().data)
    const replay = await repeatLink()
    replay.assertStatus(200)
    assert.deepEqual(replay.body().data, linked.body().data)
    await dbAssert.assertHas('company_planning_revisions', {
      company_id: 'a-studio',
      revision: revisionAfterLink,
    })
    await dbAssert.assertHas(
      'audit_entries',
      { company_id: 'a-studio', operation: 'member-resource.linked', entity_id: ownerId },
      1
    )
    const stale = await put(ownerId, 'r-barry', null)
    stale.assertStatus(409)
    await db.from('resources').where('id', 'r-clark').update({ archived_at: now })
    const archivedCurrent = await put(ownerId, 'r-barry', revision)
    archivedCurrent.assertStatus(409)
    const unlink = () =>
      signedInAs(
        client.visit('api.member_resource_link.destroy', {
          companyId: 'a-studio',
          userId: ownerId,
        }),
        ownerUser
      )
        .headers({
          'x-account-operation-id': 'member-unlink-command-0001',
          'idempotency-key': 'member-unlink-idempotency-0001',
        })
        .json({ expectedRevision: revision })
        .send()
    const cleared = await unlink()
    cleared.assertStatus(204)
    const replayCleared = await unlink()
    replayCleared.assertStatus(204)
    await dbAssert.assertHas('company_planning_revisions', {
      company_id: 'a-studio',
      revision: revisionAfterLink + 1,
    })
    await dbAssert.assertHas(
      'audit_entries',
      { company_id: 'a-studio', operation: 'member-resource.unlinked', entity_id: ownerId },
      1
    )
    const second = await put(ownerId, 'r-barry', null)
    second.assertStatus(200)
    const { id: otherId } = await db.transaction((trx) =>
      UserFactory.client(trx)
        .merge({
          email: 'barry.allen@wayne.example',
          displayName: 'Barry Allen',
          emailVerifiedAt: DateTime.now(),
        })
        .create()
    )
    await MembershipFactory.merge({ scopeId: 'a-studio', userId: otherId, role: 'viewer' }).create()
    const occupied = await put(otherId, 'r-barry', null)
    occupied.assertStatus(409)
    const clear = (userId: string, expectedRevision: string) =>
      signedInAs(
        client.visit('api.member_resource_link.destroy', { companyId: 'a-studio', userId }),
        ownerUser
      )
        .json({ expectedRevision })
        .send()
    const ownerCleared = await clear(ownerId, second.body().data.revision)
    ownerCleared.assertStatus(204)
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: ownerId })
      .update({ role: 'admin' })
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: otherId })
      .update({ status: 'active' })
    const link = await put(otherId, 'r-barry', null)
    link.assertStatus(200)
    const expected = link.body().data.revision
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: otherId })
      .update({ status: 'suspended' })
    const refusedSet = await put(otherId, 'r-barry', expected)
    refusedSet.assertStatus(409)
    const clearedUnavailable = await clear(otherId, expected)
    clearedUnavailable.assertStatus(204)
    const clearedMissing = await clear(otherId, expected)
    clearedMissing.assertStatus(409)
  })

  async function seedMatchingLinks() {
    const owner = await seedDataOwner()
    const userId = owner.id
    const revision = 'shared-revision'
    await MemberResourceFactory.merge([
      { companyId: 'a-studio', userId, resourceId: 'r-tyler', revision },
      { companyId: 'a-loft', userId, resourceId: 'r-jo', revision },
    ]).createMany(2)
    return { owner, userId, revision }
  }

  test('changing a member link leaves the same user and revision in another company alone', async ({
    client,
    db: dbAssert,
  }) => {
    const { owner, userId, revision } = await seedMatchingLinks()
    const response = await signedInAs(
      client.visit('api.member_resource_link.update', { companyId: 'a-studio', userId }),
      owner
    )
      .json({ resourceId: 'r-pam', expectedRevision: revision })
      .send()
    response.assertStatus(200)
    await dbAssert.assertHas('account_member_resources', {
      company_id: 'a-studio',
      user_id: userId,
      resource_id: 'r-pam',
      revision: response.body().data.revision,
    })
    await dbAssert.assertHas('account_member_resources', {
      company_id: 'a-loft',
      user_id: userId,
      resource_id: 'r-jo',
      revision,
    })
  })

  test('unlinking leaves the same user and revision in another company alone', async ({
    client,
    db: dbAssert,
  }) => {
    const { owner, userId, revision } = await seedMatchingLinks()
    const response = await signedInAs(
      client.visit('api.member_resource_link.destroy', { companyId: 'a-studio', userId }),
      owner
    )
      .json({ expectedRevision: revision })
      .send()
    response.assertStatus(204)
    await dbAssert.assertMissing('account_member_resources', {
      company_id: 'a-studio',
      user_id: userId,
    })
    await dbAssert.assertHas('account_member_resources', {
      company_id: 'a-loft',
      user_id: userId,
      resource_id: 'r-jo',
      revision,
    })
  })

  test('a reassignment that updates no rows conflicts without auditing or advancing', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const owner = await seedDataOwner()
    const userId = owner.id
    const revision = 'original-revision'
    await MemberResourceFactory.merge({
      companyId: 'a-studio',
      userId,
      resourceId: 'r-tyler',
      revision,
    }).create()
    await dbAssert.assertMissing('company_planning_revisions', { company_id: 'a-studio' })
    await db.rawQuery(`CREATE TRIGGER ignore_member_link_update BEFORE UPDATE OF resource_id
      ON account_member_resources WHEN OLD.company_id = 'a-studio' BEGIN SELECT RAISE(IGNORE); END`)
    try {
      const response = await signedInAs(
        client.visit('api.member_resource_link.update', { companyId: 'a-studio', userId }),
        owner
      )
        .json({ resourceId: 'r-pam', expectedRevision: revision })
        .send()
      response.assertStatus(409)
      assert.equal(firstError(response).code, 'E_CONFLICT')
    } finally {
      await db.rawQuery('DROP TRIGGER ignore_member_link_update')
    }
    await dbAssert.assertHas('account_member_resources', {
      company_id: 'a-studio',
      user_id: userId,
      resource_id: 'r-tyler',
      revision,
    })
    await dbAssert.assertMissing('audit_entries', {
      company_id: 'a-studio',
      operation: 'member-resource.linked',
      entity_id: userId,
    })
    await dbAssert.assertMissing('company_planning_revisions', { company_id: 'a-studio' })
  })
})
