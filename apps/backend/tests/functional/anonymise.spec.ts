import { MemberResourceFactory } from '#database/factories/member_resource_factory'
import { MembershipFactory } from '#database/factories/membership_factory'
import { DeletedBatchFactory } from '#database/factories/deleted_batch_factory'
import { PlanningMutationFactory } from '#database/factories/planning_mutation_factory'
import { AuditEntryFactory } from '#database/factories/audit_entry_factory'
import { createIdentity, fixtureSession } from '#tests/helpers/identities'
import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import {
  withSessionCookie,
  signedInAs,
  createFixtureCompanyForOwner,
  resetAuthenticatedData,
  seedDataOwner,
} from '#tests/helpers/authenticated_data_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { insertProductRows } from '#tests/helpers/product_rows'
import { readState } from '#tests/helpers/state_fixture'
import { seed } from '@capacitylens/shared/data/seed'
import { PlanningRevisionService } from '#services/planning_revision_service'
import type { ApiClient, ApiRequest } from '@japa/api-client'
import { readPlanningRevision } from '#tests/helpers/data/planning_revision'
import { errorBody, firstError } from '#tests/helpers/http_errors'

const planningRevisions = new PlanningRevisionService()

const companyId = 'a-studio'
const password = 'fixture-password-2026'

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
        // Naming a history makes the delete undoable, so the company holds a history to clear.
        historyId: randomUUID(),
        intent: { operation: 'allocation.delete', id: allocation.id },
      })
      .send()
    removed.assertStatus(200)
    const groupId = (removed.body().data as { restoration: { replacementGroupId: string } })
      .restoration.replacementGroupId
    return { allocation, groupId, mutationId }
  }

  async function restoreAllocation(client: ApiClient, cookie: string, groupId: string) {
    const baseRevision = await readPlanningRevision(companyId)
    return withSessionCookie(client.visit('api.planning_mutations.store', { companyId }), cookie)
      .json({
        mutationId: randomUUID(),
        baseRevision,
        intent: { operation: 'planning.restoreGroup', restorationGroupId: groupId },
      })
      .send()
  }

  async function insertOtherCompanyRestoration(actorId: string) {
    const groupId = randomUUID()
    const mutationId = randomUUID()
    const sessionId = await fixtureSession(actorId)
    const createdAt = DateTime.utc()
    const revision = (await readPlanningRevision('a-loft')) + 1
    await DeletedBatchFactory.merge({
      id: groupId,
      companyId: 'a-loft',
      actorId,
      accountSessionId: sessionId,
      mutationId,
      createdAt,
    }).create()
    await db.table('deleted_rows').insert({
      deleted_batch_id: groupId,
      entity: 'allocations',
      row_id: 'fixture-other-company-allocation',
      payload_json: JSON.stringify({ kind: 'row' }),
    })
    await PlanningMutationFactory.merge({
      companyId: 'a-loft',
      mutationId,
      actorId,
      revision,
      restorationGroupId: groupId,
      originSessionId: sessionId,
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
    return { groupId, mutationId, revision }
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
    assert.isDefined(allocation)
    await db.from('allocations').where({ id: allocation!.id }).update({ note: 'Private note' })
    const timeOff = await db
      .from('time_off')
      .where({ company_id: companyId, resource_id: target.id })
      .first()
    assert.isDefined(timeOff)
    await db.from('time_off').where({ id: timeOff!.id }).update({ note: 'Private time off note' })
    const deleted = await deleteAllocation(
      signedInAs(client.visit('api.planning_mutations.store', { companyId }), user),
      other.id
    )
    const savedRows = await db.from('deleted_rows').where('deleted_batch_id', deleted.groupId)
    assert.isAbove(savedRows.length, 0)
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
    const scrubbed = await db.from('resources').where('id', target.id).first()
    assert.equal(
      scrubbed.name,
      `Removed person #${target.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`
    )
    assert.equal(scrubbed.job_title, 'Removed resource')
    assert.isNull(scrubbed.avatar_url)
    const untouched = await db.from('resources').where('id', other.id).first()
    assert.equal(untouched.name, other.name)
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
    await dbAssert.assertMissing('deleted_batches', { id: deleted.groupId })
    await dbAssert.assertMissing('planning_histories', { company_id: companyId })
    await dbAssert.assertMissing('deleted_rows', { deleted_batch_id: deleted.groupId })
    await dbAssert.assertMissing('allocations', { id: deleted.allocation.id })
    await dbAssert.assertHas('audit_entries', { company_id: companyId, operation: 'anonymise' }, 1)
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, companyId)),
      before + 1
    )
  })

  test('resource anonymisation also scrubs the notes of soft-deleted rows outside any group', async ({
    client,
    assert,
  }) => {
    const user = await seedDataOwner(true)
    // A soft-delete marker as the package stores it, in Lucid's date-time format.
    const deletedAt = '2026-11-24 10:11:12'
    const noted = { note: 'Arkham visit', deleted_at: deletedAt }
    const allocation = await db.from('allocations').where('company_id', companyId).first()
    await db.from('allocations').where('id', allocation.id).update(noted)
    const timeOff = await db
      .from('time_off')
      .where({ company_id: companyId, resource_id: allocation.resource_id })
      .first()
    assert.isDefined(timeOff)
    await db.from('time_off').where('id', timeOff.id).update(noted)
    const changed = await signedInAs(
      client.visit('api.resource_anonymisations.store', {
        companyId,
        id: allocation.resource_id,
      }),
      user
    )
      .json({})
      .send()
    changed.assertStatus(204)
    for (const [table, id] of [
      ['allocations', allocation.id],
      ['time_off', timeOff.id],
    ]) {
      const row = await db.from(table).where('id', id).first()
      assert.equal(row.deleted_at, deletedAt, table)
      assert.isNull(row.note, table)
    }
  })

  test('an Editor cannot anonymise an individual resource', async ({ client, assert }) => {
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
    const unchanged = await db.from('resources').where('id', target.id).first()
    assert.equal(unchanged.name, target.name)
  })

  test('requires proof and scrubs all resources in one audited revision while retaining company identity', async ({
    client,
    assert,
  }) => {
    const { cookie, userId } = await resetAuthenticatedData(client, true)
    const foreignDelete = await insertOtherCompanyRestoration(userId)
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
    assert.isDefined(allocation)
    await db
      .from('allocations')
      .where({ id: allocation!.id })
      .update({ note: 'Sensitive allocation note' })
    const timeOff = await db
      .from('time_off')
      .where({ company_id: companyId, resource_id: resource.id })
      .first()
    assert.isDefined(timeOff)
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
    assert.lengthOf(commandCommitmentsBefore, 1)
    const auditBefore = await db.from('audit_entries').where('company_id', companyId).select('*')
    const foreignGroupBefore = await db
      .from('deleted_batches')
      .where('id', foreignDelete.groupId)
      .first()
    const foreignPayloadBefore = await db
      .from('deleted_rows')
      .where('deleted_batch_id', foreignDelete.groupId)
      .select('*')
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
    assert.lengthOf(await db.from('deleted_batches').where('company_id', companyId), 0)
    assert.lengthOf(await db.from('planning_histories').where('company_id', companyId), 0)
    assert.lengthOf(
      await db.from('deleted_rows').where('deleted_batch_id', selectedDelete.groupId),
      0
    )
    assert.isNull(await db.from('allocations').where('id', selectedDelete.allocation.id).first())
    assert.isDefined(
      await db
        .from('planning_mutations')
        .where({ company_id: companyId, mutation_id: selectedDelete.mutationId })
        .first()
    )
    assert.isDefined(await db.from('deleted_batches').where('id', foreignDelete.groupId).first())
    assert.deepEqual(
      await db.from('deleted_batches').where('id', foreignDelete.groupId).first(),
      foreignGroupBefore
    )
    assert.deepEqual(
      await db.from('deleted_rows').where('deleted_batch_id', foreignDelete.groupId).select('*'),
      foreignPayloadBefore
    )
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
    assert.equal(memberships.find((membership) => membership.user_id === userId)?.role, 'owner')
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
    assert.lengthOf(auditAfter, auditBefore.length + 1)
    assert.deepEqual(auditAfter.slice(0, auditBefore.length), auditBefore)
    assert.equal(auditAfter.at(-1)?.operation, 'anonymise')
    assert.equal(auditAfter.at(-1)?.entity_id, companyId)
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, companyId)),
      before + 1
    )
  })

  test('a failed audit write restores saved rows, leaves proof usable and permits restoration', async ({
    client,
    assert,
  }) => {
    const { cookie } = await resetAuthenticatedData(client, true)
    const resource = await db.from('resources').where('company_id', companyId).first()
    const allocation = await db
      .from('allocations')
      .where({ company_id: companyId, resource_id: resource.id })
      .first()
    assert.isDefined(allocation)
    await db.from('allocations').where({ id: allocation!.id }).update({ note: 'Private note' })
    const deleted = await deleteAllocation(
      withSessionCookie(client.visit('api.planning_mutations.store', { companyId }), cookie),
      resource.id
    )
    const groupId = deleted.groupId
    const groupBefore = await db.from('deleted_batches').where('id', groupId).first()
    const payloadBefore = await db
      .from('deleted_rows')
      .where('deleted_batch_id', groupId)
      .select('*')
    const commitmentBefore = await db
      .from('planning_mutations')
      .where({ company_id: companyId, mutation_id: deleted.mutationId })
      .first()
    assert.isDefined(groupBefore)
    assert.isAbove(payloadBefore.length, 0)
    assert.isDefined(commitmentBefore)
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
    const restoredResource = await db.from('resources').where('id', resource.id).first()
    assert.equal(restoredResource.name, resource.name)
    assert.deepEqual(await db.from('deleted_batches').where('id', groupId).first(), groupBefore)
    assert.deepEqual(
      await db.from('deleted_rows').where('deleted_batch_id', groupId).select('*'),
      payloadBefore
    )
    assert.deepEqual(
      await db
        .from('planning_mutations')
        .where({ company_id: companyId, mutation_id: deleted.mutationId })
        .first(),
      commitmentBefore
    )
    assert.lengthOf(
      await db
        .from('password_confirmations')
        .where({ id: confirmationId })
        .whereNull('consumed_at'),
      1
    )
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, companyId)),
      before
    )
    const restored = await restoreAllocation(client, cookie, groupId)
    restored.assertStatus(200)
    const restoredAllocation = await db.from('allocations').where('id', allocation!.id).first()
    assert.equal(restoredAllocation?.note, 'Private note')
    const consumedGroup = await db.from('deleted_batches').where('id', groupId).first()
    assert.isDefined(consumedGroup?.consumed_at)
    assert.deepEqual(
      await db.from('deleted_rows').where('deleted_batch_id', groupId).select('*'),
      payloadBefore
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
    assert,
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
    const unchangedBefore = await db.from('resources').where('id', before.id).first()
    assert.equal(unchangedBefore.name, before.name)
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
    const unchangedAfter = await db.from('resources').where('id', before.id).first()
    assert.equal(unchangedAfter.name, before.name)
    assert.lengthOf(
      await db.from('audit_entries').where({ company_id: companyId, operation: 'anonymise' }),
      1
    )
  })

  test('an Editor cannot anonymise the company with a previously issued Owner proof', async ({
    client,
    assert,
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
    const unchanged = await db.from('resources').where('id', resource.id).first()
    assert.equal(unchanged.name, resource.name)
    assert.lengthOf(
      await db
        .from('password_confirmations')
        .where({ id: confirmationId })
        .whereNull('consumed_at'),
      1
    )
  })

  test('a scrubbed deleted allocation refuses restoration with 409 and removes its saved note', async ({
    client,
    assert,
  }) => {
    const { cookie } = await resetAuthenticatedData(client, true)
    const allocation = await db.from('allocations').where('company_id', companyId).first()
    await db.from('allocations').where('id', allocation.id).update({ note: 'Private note' })
    const removed = await withSessionCookie(
      client.visit('api.planning_mutations.store', { companyId }),
      cookie
    )
      .json({
        mutationId: randomUUID(),
        baseRevision: 0,
        intent: { operation: 'allocation.delete', id: allocation.id },
      })
      .send()
    removed.assertStatus(200)
    const groupId = (removed.body().data as { restoration: { replacementGroupId: string } })
      .restoration.replacementGroupId
    const confirmationId = await proof(client, cookie)
    const scrubbed = await withSessionCookie(
      client.visit('api.company_anonymisations.store', { companyId }),
      cookie
    )
      .json({ confirmationId })
      .send()
    scrubbed.assertStatus(204)
    assert.lengthOf(await db.from('deleted_batches').where('id', groupId), 0)
    assert.lengthOf(await db.from('deleted_rows').where('deleted_batch_id', groupId), 0)
    const commitment = await db
      .from('planning_mutations')
      .where({ company_id: companyId, restoration_group_id: groupId })
      .first()
    assert.isNumber(commitment.origin_session_id)
    const revision = await db.transaction((trx) =>
      planningRevisions.getPlanningRevision(trx, companyId)
    )
    const restored = await withSessionCookie(
      client.visit('api.planning_mutations.store', { companyId }),
      cookie
    )
      .json({
        mutationId: randomUUID(),
        baseRevision: revision,
        intent: { operation: 'planning.restoreGroup', restorationGroupId: groupId },
      })
      .send()
    restored.assertStatus(409)
    assert.lengthOf(await db.from('allocations').where('id', allocation.id), 0)
    const unknown = await withSessionCookie(
      client.visit('api.planning_mutations.store', { companyId }),
      cookie
    )
      .json({
        mutationId: randomUUID(),
        baseRevision: revision,
        intent: { operation: 'planning.restoreGroup', restorationGroupId: randomUUID() },
      })
      .send()
    unknown.assertStatus(403)
    const sameOwner = await User.findByOrFail('email', 'bruce.wayne@wayne.example')
    const foreignSession = await signedInAs(
      client.visit('api.planning_mutations.store', { companyId }),
      sameOwner
    )
      .json({
        mutationId: randomUUID(),
        baseRevision: revision,
        intent: { operation: 'planning.restoreGroup', restorationGroupId: groupId },
      })
      .send()
    foreignSession.assertStatus(403)

    const wrongCompany = await withSessionCookie(
      client.visit('api.planning_mutations.store', { companyId: 'a-loft' }),
      cookie
    )
      .json({
        mutationId: randomUUID(),
        baseRevision: await db.transaction((trx) =>
          planningRevisions.getPlanningRevision(trx, 'a-loft')
        ),
        intent: { operation: 'planning.restoreGroup', restorationGroupId: groupId },
      })
      .send()
    wrongCompany.assertStatus(403)
    assert.equal(firstError(wrongCompany).code, 'E_AUTHORIZATION_DENIED')

    const otherActorId = await createIdentity('diana.prince@wayne.example', {
      password,
      name: 'Diana Prince',
    })
    await MembershipFactory.merge({ scopeId: companyId, userId: otherActorId }).create()
    const otherActor = await signedInAs(
      client.visit('api.planning_mutations.store', { companyId }),
      await User.findOrFail(otherActorId)
    )
      .json({
        mutationId: randomUUID(),
        baseRevision: await db.transaction((trx) =>
          planningRevisions.getPlanningRevision(trx, companyId)
        ),
        intent: { operation: 'planning.restoreGroup', restorationGroupId: groupId },
      })
      .send()
    otherActor.assertStatus(403)
    assert.equal(firstError(otherActor).code, 'E_AUTHORIZATION_DENIED')
  })
})
