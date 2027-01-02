import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { MembershipFactory } from '#database/factories/membership_factory'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'
import { createFixtureCompanyForOwner, signedInAs } from '#tests/helpers/authenticated_data_fixture'
import { clearIdentities, createIdentity } from '#tests/helpers/identities'
import { firstError } from '#tests/helpers/http_errors'
import { AuditService } from '#services/audit_service'
import User from '#models/user'

const endpoint = 'api.company_audit_events.index'

test.group('company audit events reader', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
  })

  async function createOwner() {
    const id = await createIdentity('owner@audit.example', { name: 'Owner Name' })
    await createFixtureCompanyForOwner(id, 'Audit Co', 'a-studio')
    return User.findOrFail(id)
  }

  test('requires an active Owner even when called directly', async ({ client }) => {
    await createOwner()
    for (const role of ['admin', 'editor', 'viewer', 'outsider'] as const) {
      const userId = await createIdentity(`${role}@audit.example`)
      if (role !== 'outsider') {
        await MembershipFactory.merge({ scopeId: 'a-studio', userId, role }).create()
      }
      const response = await signedInAs(
        client.visit(endpoint, { companyId: 'a-studio' }),
        await User.findOrFail(userId)
      ).send()
      response.assertStatus(403)
    }
  })

  test('filters before paging tied timestamps and rechecks ownership between pages', async ({
    client,
    assert,
  }) => {
    const owner = await createOwner()
    const ownerId = owner.id
    const targetId = await createIdentity('editor@audit.example', { name: 'Editor Name' })
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: targetId,
      role: 'editor',
    }).create()
    const recordedAt = new Date().toISOString()
    const visibleActions = [
      'member.role_changed',
      'member.status_changed',
      'ownership.transferred',
      'invitation.accepted',
      'admission.completed',
      'member_resource.linked',
      'member_resource.unlinked',
    ] as const
    const event = {
      recorded_at: recordedAt,
      action: 'member.role_changed',
      outcome: 'succeeded',
      source: 'capacitylens',
      actor_kind: 'user',
      actor_id: ownerId,
      scope_type: 'company',
      scope_id: 'a-studio',
      subject_type: 'membership',
      subject_id: targetId,
      metadata: JSON.stringify({ changedFields: ['role'] }),
    }
    const visible = Array.from({ length: 27 }, (_, index) => ({
      ...event,
      action: visibleActions[index % visibleActions.length]!,
    }))
    await db.table('audit_events').insert([
      { ...event, recorded_at: new Date(Date.now() - 366 * 86_400_000).toISOString() },
      ...visible.slice(0, 12),
      {
        ...event,
        action: 'identity.credentials_changed',
        metadata: JSON.stringify({ changedFields: ['password'] }),
      },
      {
        ...event,
        action: 'identity.owner_recovery_issued',
        actor_kind: 'operator',
        actor_id: null,
      },
      { ...event, action: 'future.unknown_event' },
      { ...event, scope_id: 'another-company' },
      { ...event, scope_type: 'other-scope' },
      { ...event, source: 'other-integration' },
      { ...event, outcome: 'failed' },
      ...visible.slice(12),
    ])

    const first = await signedInAs(client.visit(endpoint, { companyId: 'a-studio' }), owner).send()
    assert.equal(first.status(), 200, JSON.stringify(first.body()))
    const firstData = (first.body() as { data: { items: unknown[]; nextCursor: string | null } })
      .data
    assert.equal(firstData.items.length, 25)
    assert.isString(firstData.nextCursor)
    assert.deepEqual(firstData.items[0], {
      recordedAt,
      action: visible.at(-1)!.action,
      actorName: 'Owner Name',
      targetName: 'Editor Name',
    })
    assert.notInclude(JSON.stringify(first.body()), 'identity.credentials_changed')
    assert.notInclude(JSON.stringify(first.body()), 'identity.owner_recovery_issued')
    assert.notInclude(JSON.stringify(first.body()), 'future.unknown_event')
    assert.notInclude(JSON.stringify(first.body()), 'password')
    assert.notInclude(JSON.stringify(first.body()), 'owner@audit.example')
    assert.notInclude(JSON.stringify(first.body()), ownerId)

    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: ownerId })
      .update({ role: 'admin' })
    const revokedPageAccess = await signedInAs(
      client.visit(endpoint, { companyId: 'a-studio' }).qs({ cursor: firstData.nextCursor }),
      owner
    ).send()
    revokedPageAccess.assertStatus(403)
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: ownerId })
      .update({ role: 'owner' })

    const second = await signedInAs(
      client.visit(endpoint, { companyId: 'a-studio' }).qs({ cursor: firstData.nextCursor }),
      owner
    ).send()
    second.assertStatus(200)
    const secondData = (second.body() as { data: { items: unknown[]; nextCursor: string | null } })
      .data
    assert.equal(secondData.items.length, 2)
    assert.isNull(secondData.nextCursor)
    assert.equal(firstData.items.length + secondData.items.length, 27)
    assert.deepEqual(
      [...firstData.items, ...secondData.items].map((item) => (item as { action: string }).action),
      visible.reverse().map((row) => row.action)
    )
  })

  test('returns an empty page and rejects a malformed cursor', async ({ client }) => {
    const owner = await createOwner()
    const empty = await signedInAs(client.visit(endpoint, { companyId: 'a-studio' }), owner).send()
    empty.assertStatus(200)
    empty.assertBodyContains({ data: { items: [], nextCursor: null } })

    const malformed = await signedInAs(
      client.visit(endpoint, { companyId: 'a-studio' }).qs({ cursor: 'not-a-cursor' }),
      owner
    ).send()
    malformed.assertStatus(422)
  })

  test('does not resolve names for missing actors or unavailable targets', async ({
    client,
    assert,
  }) => {
    const owner = await createOwner()
    const recordedAt = new Date().toISOString()
    const suspendedId = await createIdentity('suspended@audit.example', {
      name: 'Hidden Member Name',
    })
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: suspendedId,
      role: 'editor',
      status: 'suspended',
    }).create()
    await db.table('audit_events').insert({
      recorded_at: recordedAt,
      action: 'member.role_changed',
      outcome: 'succeeded',
      source: 'capacitylens',
      actor_kind: 'user',
      actor_id: 'deleted-account-id',
      scope_type: 'company',
      scope_id: 'a-studio',
      subject_type: 'membership',
      subject_id: suspendedId,
      metadata: JSON.stringify({ operation: 'member.role_changed', changedFields: ['role'] }),
    })

    const response = await signedInAs(
      client.visit(endpoint, { companyId: 'a-studio' }),
      owner
    ).send()
    response.assertStatus(200)
    const data = (response.body() as { data: { items: unknown[] } }).data
    assert.deepEqual(data.items, [
      {
        recordedAt,
        action: 'member.role_changed',
        actorName: null,
        targetName: null,
      },
    ])
  })

  test('keeps email addresses and anonymised resource details out of the response', async ({
    client,
    assert,
  }) => {
    const owner = await createOwner()
    const actorId = await createIdentity('admin@audit.example', {
      name: 'Admin (admin@audit.example)',
    })
    await MembershipFactory.merge({ scopeId: 'a-studio', userId: actorId, role: 'admin' }).create()
    const recordedAt = new Date().toISOString()
    // Resource IDs and user IDs belong to different namespaces, even if they coincide.
    await db.transaction((trx) =>
      new AuditService().writeAudit(
        trx,
        {
          companyId: 'a-studio',
          actorId,
          action: 'anonymise',
          entity: 'resources',
          entityId: owner.id,
          fields: ['name', 'jobTitle', 'allocations.note'],
        },
        recordedAt
      )
    )
    const response = await signedInAs(
      client.visit(endpoint, { companyId: 'a-studio' }),
      owner
    ).send()
    response.assertStatus(200)
    assert.deepEqual(response.body(), {
      data: {
        items: [{ recordedAt, action: 'company.anonymise', actorName: null, targetName: null }],
        nextCursor: null,
      },
    })
  })

  test('refuses the reader while View as member is active', async ({ client, assert }) => {
    const owner = await createOwner()
    const targetId = await createIdentity('masquerade-target@audit.example', {
      name: 'Target Name',
    })
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: targetId,
      role: 'viewer',
    }).create()

    const started = await signedInAs(
      client.visit('api.masquerade.store', { companyId: 'a-studio' }),
      owner
    )
      .header('sec-fetch-site', 'same-origin')
      .json({ targetUserId: targetId })
      .send()
    started.assertStatus(200)
    const token = (started.body().data as { masqueradeToken: string }).masqueradeToken
    const response = await signedInAs(client.visit(endpoint, { companyId: 'a-studio' }), owner)
      .header('X-Masquerade-Context', token)
      .send()
    response.assertStatus(403)
    assert.equal(firstError(response).code, 'E_MASQUERADE_ACTION_BLOCKED')
  })
})
