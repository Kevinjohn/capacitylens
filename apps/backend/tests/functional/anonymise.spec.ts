import { MemberResourceFactory } from '#database/factories/member_resource_factory'
import { PlanningMutationFactory } from '#database/factories/planning_mutation_factory'
import { AuditEntryFactory } from '#database/factories/audit_entry_factory'
import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import {
  withSessionCookie,
  signedInAs,
  createFixtureCompanyForOwner,
  resetAuthenticatedData,
  seedDataOwner,
} from '#tests/helpers/authenticated_data_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { randomUUID } from 'node:crypto'
import { insertProductRows } from '#tests/helpers/product_rows'
import { readState } from '#tests/helpers/state_fixture'
import { seed } from '@capacitylens/shared/data/seed'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import type { ApiClient, ApiRequest } from '@japa/api-client'
import { readPlanningRevision } from '#tests/helpers/data/planning_revision'
import { errorBody } from '#tests/helpers/http_errors'

const planningRevisions = new PlanningRevisionService(new PlanningEventsService())

const companyId = 'a-studio'

test.group('company anonymisation', (group) => {
  async function proof(client: ApiClient, cookie: string) {
    const issued = await withSessionCookie(client.visit('api.password_confirmations.store'), cookie)
      .json({ action: 'anonymise', companyId, intent: {}, password: 'fixture-password-2026' })
      .send()
    issued.assertStatus(200)
    return (issued.body().data as { confirmationId: string }).confirmationId
  }

  /** Deletes `resourceId`'s allocation through `request`, a signed-in planning mutation request. */
  async function deleteAllocation(request: ApiRequest, resourceId: string) {
    const allocation = await db
      .from('allocations')
      .where({ company_id: companyId, resource_id: resourceId })
      .first()
    if (!allocation) throw new Error(`Missing allocation for resource ${resourceId}`)
    const baseRevision = await readPlanningRevision(companyId)
    const mutationId = randomUUID()
    const removed = await request
      .json({
        mutationId,
        baseRevision,
        intent: { operation: 'allocation.delete', id: allocation.id },
      })
      .send()
    removed.assertStatus(200)
    return { allocation, mutationId }
  }

  async function insertOtherCompanyMutation(actorId: string) {
    const mutationId = randomUUID()
    const createdAt = new Date().toISOString()
    const revision = (await readPlanningRevision('a-loft')) + 1
    await PlanningMutationFactory.merge({
      companyId: 'a-loft',
      mutationId,
      actorId,
      revision,
      createdAt,
    }).create()
    await db.from('company_planning_revisions').where('company_id', 'a-loft').update({ revision })
    await AuditEntryFactory.merge({
      companyId: 'a-loft',
      actorId,
      operation: 'allocation.delete',
      entity: 'planning',
      entityId: mutationId,
      details: JSON.stringify({ changedFields: ['allocations'] }),
      createdAt,
      updatedAt: createdAt,
    }).create()
    return { mutationId, revision }
  }

  group.setup(() => freshDatabase())

  test('resource anonymisation scrubs only its person and notes with one audit and revision', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const user = await seedDataOwner(true)
    const otherCompanyId = await createFixtureCompanyForOwner(
      user.id,
      'Stark Industries',
      'a-anonymise-other'
    )
    const person = seed().resources.find((row) => row.kind === 'person')!
    await insertProductRows('resources', [
      { ...person, id: 'r-anonymise-other', companyId: otherCompanyId, disciplineId: null },
    ])
    const otherBefore = await readState(otherCompanyId, true)
    const resources = await db.from('resources').where('company_id', companyId).limit(2)
    const target = resources[0]!
    const other = resources[1]!
    await db
      .from('resources')
      .where('id', target.id)
      .update({ avatar_url: 'https://example.invalid/avatar.png' })
    const allocation = await db
      .from('allocations')
      .where({ company_id: companyId, resource_id: target.id })
      .first()
    await dbAssert.assertHas('allocations', { company_id: companyId, resource_id: target.id })
    await db.from('allocations').where({ id: allocation!.id }).update({ note: 'Private note' })
    const timeOff = await db
      .from('time_off')
      .where({ company_id: companyId, resource_id: target.id })
      .first()
    await dbAssert.assertHas('time_off', { company_id: companyId, resource_id: target.id })
    await db.from('time_off').where({ id: timeOff!.id }).update({ note: 'Private time off note' })
    const deleted = await deleteAllocation(
      signedInAs(client.visit('api.planning_mutations.store', { companyId }), user),
      other.id
    )
    const before = await db.transaction((trx) =>
      planningRevisions.getPlanningRevision(trx, companyId)
    )
    const changed = await signedInAs(
      client.visit('api.resource_anonymisations.store', { companyId, id: target.id }),
      user
    )
      .json({})
      .send()
    changed.assertStatus(204)
    assert.deepEqual(await readState(otherCompanyId, true), otherBefore)
    await dbAssert.assertHas('resources', {
      id: target.id,
      name: `Removed person #${target.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`,
      job_title: 'Removed resource',
      avatar_url: null,
    })
    await dbAssert.assertHas('resources', { id: other.id, name: other.name })
    assert.lengthOf(
      await db
        .from('allocations')
        .where({ company_id: companyId, resource_id: target.id })
        .whereNotNull('note'),
      0
    )
    assert.lengthOf(
      await db
        .from('time_off')
        .where({ company_id: companyId, resource_id: target.id })
        .whereNotNull('note'),
      0
    )
    await dbAssert.assertMissing('allocations', { id: deleted.allocation.id })
    await dbAssert.assertHas('audit_entries', { company_id: companyId, operation: 'anonymise' }, 1)
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, companyId)),
      before + 1
    )
  })

  test('an Editor cannot anonymise an individual resource', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const user = await seedDataOwner(true)
    const target = await db.from('resources').where('company_id', companyId).first()
    const missing = await signedInAs(
      client.visit('api.resource_anonymisations.store', { companyId, id: 'no-such-person' }),
      user
    )
      .json({})
      .send()
    missing.assertStatus(404)
    assert.deepEqual(missing.body(), errorBody('E_NOT_FOUND', 'Not found.'))
    await db
      .from('memberships')
      .where({ scope_id: companyId, user_id: user.id })
      .update({ role: 'editor' })
    const refused = await signedInAs(
      client.visit('api.resource_anonymisations.store', { companyId, id: target.id }),
      user
    )
      .json({})
      .send()
    refused.assertStatus(403)
    await dbAssert.assertHas('resources', { id: target.id, name: target.name })
  })

  test('requires proof and scrubs all resources in one audited revision while retaining company identity', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie, userId } = await resetAuthenticatedData(client, true)
    await insertOtherCompanyMutation(userId)
    const foreignProductBefore = await readState('a-loft', true)
    const resource = await db.from('resources').where('company_id', companyId).first()
    await MemberResourceFactory.merge({
      id: 'link-bruce-person',
      companyId,
      userId,
      resourceId: resource.id,
      revision: 'test',
    }).create()
    await db
      .from('resources')
      .where('id', resource.id)
      .update({ avatar_url: 'https://example.invalid/person.png' })
    const allocation = await db
      .from('allocations')
      .where({ company_id: companyId, resource_id: resource.id })
      .first()
    await dbAssert.assertHas('allocations', { company_id: companyId, resource_id: resource.id })
    await db
      .from('allocations')
      .where({ id: allocation!.id })
      .update({ note: 'Sensitive allocation note' })
    const timeOff = await db
      .from('time_off')
      .where({ company_id: companyId, resource_id: resource.id })
      .first()
    await dbAssert.assertHas('time_off', { company_id: companyId, resource_id: resource.id })
    await db.from('time_off').where({ id: timeOff!.id }).update({ note: 'Sensitive time off note' })
    const selectedDelete = await deleteAllocation(
      withSessionCookie(client.visit('api.planning_mutations.store', { companyId }), cookie),
      resource.id
    )
    const membershipBefore = await db.from('memberships').where('scope_id', companyId).select('*')
    const memberLinksBefore = await db
      .from('account_member_resources')
      .where('company_id', companyId)
      .select('*')
    const planningCommitmentsBefore = await db
      .from('planning_mutations')
      .where('company_id', companyId)
      .select('*')
    const receiptStamp = new Date().toISOString()
    await db.table('request_receipts').insert({
      id: 'retained-member-command',
      scope_id: companyId,
      command_id: 'retained-member-command-0001',
      operation: JSON.stringify(['change-member-role', userId]),
      request_key: 'retained-member-key-0001',
      payload_hash: 'a'.repeat(64),
      state: 'completed',
      result: JSON.stringify({ userId, role: 'owner' }),
      created_at: receiptStamp,
      updated_at: receiptStamp,
    })
    const commandCommitmentsBefore = await db
      .from('request_receipts')
      .where('scope_id', companyId)
      .select('*')
    await dbAssert.assertHas('request_receipts', { scope_id: companyId }, 1)
    const auditBefore = await db.from('audit_entries').where('company_id', companyId).select('*')
    const foreignCommitmentsBefore = await db
      .from('planning_mutations')
      .where('company_id', 'a-loft')
      .select('*')
    const foreignRevisionBefore = await db.transaction((trx) =>
      planningRevisions.getPlanningRevision(trx, 'a-loft')
    )
    const foreignAuditBefore = await db
      .from('audit_entries')
      .where('company_id', 'a-loft')
      .select('*')
    const companyBefore = await db.from('companies').where('id', companyId).first()
    const before = await db.transaction((trx) =>
      planningRevisions.getPlanningRevision(trx, companyId)
    )
    const missing = await withSessionCookie(
      client.visit('api.company_anonymisations.store', { companyId }),
      cookie
    )
      .json({ confirmationId: '' })
      .send()
    missing.assertStatus(403)
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, companyId)),
      before
    )
    const confirmationId = await proof(client, cookie)
    const applied = await withSessionCookie(
      client.visit('api.company_anonymisations.store', { companyId }),
      cookie
    )
      .json({ confirmationId })
      .send()
    applied.assertStatus(204)
    const resources = await db.from('resources').where('company_id', companyId)
    assert.isAbove(resources.length, 0)
    for (const savedResource of resources) {
      assert.equal(
        savedResource.name,
        `Removed person #${savedResource.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`
      )
      assert.equal(savedResource.job_title, 'Removed resource')
      assert.isNull(savedResource.avatar_url)
    }
    await dbAssert.assertMissing('allocations', { id: selectedDelete.allocation.id })
    await dbAssert.assertHas('planning_mutations', {
      company_id: companyId,
      mutation_id: selectedDelete.mutationId,
    })
    assert.deepEqual(
      await db.from('planning_mutations').where('company_id', 'a-loft').select('*'),
      foreignCommitmentsBefore
    )
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, 'a-loft')),
      foreignRevisionBefore
    )
    assert.deepEqual(
      await db.from('audit_entries').where('company_id', 'a-loft').select('*'),
      foreignAuditBefore
    )
    assert.deepEqual(await readState('a-loft', true), foreignProductBefore)
    assert.lengthOf(
      await db
        .from('allocations')
        .where({ company_id: companyId, resource_id: resource.id })
        .whereNotNull('note'),
      0
    )
    assert.lengthOf(
      await db
        .from('time_off')
        .where({ company_id: companyId, resource_id: resource.id })
        .whereNotNull('note'),
      0
    )
    assert.deepEqual(await db.from('companies').where('id', companyId).first(), companyBefore)
    const memberships = await db.from('memberships').where('scope_id', companyId)
    assert.isAbove(memberships.length, 0)
    assert.deepEqual(memberships, membershipBefore)
    await dbAssert.assertHas('memberships', { scope_id: companyId, user_id: userId, role: 'owner' })
    assert.deepEqual(
      await db.from('account_member_resources').where('company_id', companyId).select('*'),
      memberLinksBefore
    )
    assert.deepEqual(
      await db.from('planning_mutations').where('company_id', companyId).select('*'),
      planningCommitmentsBefore
    )
    assert.deepEqual(
      await db.from('request_receipts').where('scope_id', companyId).select('*'),
      commandCommitmentsBefore
    )
    const auditAfter = await db.from('audit_entries').where('company_id', companyId).select('*')
    await dbAssert.assertHas('audit_entries', { company_id: companyId }, auditBefore.length + 1)
    assert.deepEqual(auditAfter.slice(0, auditBefore.length), auditBefore)
    assert.equal(auditAfter.at(-1)?.operation, 'anonymise')
    assert.equal(auditAfter.at(-1)?.entity_id, companyId)
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, companyId)),
      before + 1
    )
  })

  test('a failed audit write rolls back scrubbed rows and leaves proof usable', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie } = await resetAuthenticatedData(client, true)
    const resource = await db.from('resources').where('company_id', companyId).first()
    const allocation = await db
      .from('allocations')
      .where({ company_id: companyId, resource_id: resource.id })
      .first()
    await dbAssert.assertHas('allocations', { company_id: companyId, resource_id: resource.id })
    await db.from('allocations').where({ id: allocation!.id }).update({ note: 'Private note' })
    const before = await db.transaction((trx) =>
      planningRevisions.getPlanningRevision(trx, companyId)
    )
    const confirmationId = await proof(client, cookie)
    await db.rawQuery(`CREATE TRIGGER fail_anonymise_audit BEFORE INSERT ON audit_entries
      WHEN NEW.operation = 'anonymise' BEGIN SELECT RAISE(ABORT, 'injected failure'); END`)
    try {
      const failed = await withSessionCookie(
        client.visit('api.company_anonymisations.store', { companyId }),
        cookie
      )
        .json({ confirmationId })
        .send()
      failed.assertStatus(500)
    } finally {
      await db.rawQuery('DROP TRIGGER fail_anonymise_audit')
    }
    await dbAssert.assertHas('resources', { id: resource.id, name: resource.name })
    await dbAssert.assertHas('allocations', { id: allocation!.id, note: 'Private note' })
    await dbAssert.assertHas('password_confirmations', { id: confirmationId, consumed_at: null }, 1)
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, companyId)),
      before
    )
    const applied = await withSessionCookie(
      client.visit('api.company_anonymisations.store', { companyId }),
      cookie
    )
      .json({ confirmationId })
      .send()
    applied.assertStatus(204)
  })

  test('wrong-company and spent proofs do not mutate another company', async ({
    client,
    db: dbAssert,
  }) => {
    const { cookie } = await resetAuthenticatedData(client, true)
    const before = await db.from('resources').where('company_id', 'a-loft').first()
    const confirmationId = await proof(client, cookie)
    const mismatch = await withSessionCookie(
      client.visit('api.company_anonymisations.store', { companyId: 'a-loft' }),
      cookie
    )
      .json({ confirmationId })
      .send()
    mismatch.assertStatus(403)
    await dbAssert.assertHas('resources', { id: before.id, name: before.name })
    const first = await withSessionCookie(
      client.visit('api.company_anonymisations.store', { companyId }),
      cookie
    )
      .json({ confirmationId })
      .send()
    first.assertStatus(204)
    const replay = await withSessionCookie(
      client.visit('api.company_anonymisations.store', { companyId }),
      cookie
    )
      .json({ confirmationId })
      .send()
    replay.assertStatus(403)
    await dbAssert.assertHas('resources', { id: before.id, name: before.name })
    await dbAssert.assertHas('audit_entries', { company_id: companyId, operation: 'anonymise' }, 1)
  })

  test('an Editor cannot anonymise the company with a previously issued Owner proof', async ({
    client,
    db: dbAssert,
  }) => {
    const { cookie, userId } = await resetAuthenticatedData(client, true)
    const confirmationId = await proof(client, cookie)
    const resource = await db.from('resources').where('company_id', companyId).first()
    await db
      .from('memberships')
      .where({ scope_id: companyId, user_id: userId })
      .update({ role: 'editor' })
    const denied = await withSessionCookie(
      client.visit('api.company_anonymisations.store', { companyId }),
      cookie
    )
      .json({ confirmationId })
      .send()
    denied.assertStatus(403)
    await dbAssert.assertHas('resources', { id: resource.id, name: resource.name })
    await dbAssert.assertHas('password_confirmations', { id: confirmationId, consumed_at: null }, 1)
  })
})
