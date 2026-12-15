import env from '#start/env'
import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import {
  createFixtureCompanyForOwner,
  grantDataOwner,
  seedDataOwner,
  signedInAs,
} from '#tests/helpers/authenticated_data_fixture'
import { trusted } from '#tests/helpers/data/data_owner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import db from '@adonisjs/lucid/services/db'
import { seed } from '@capacitylens/shared/data/seed'
import { insertProductRows } from '#tests/helpers/product_rows'
import { readState } from '#tests/helpers/state_fixture'
import { UserFactory } from '#database/factories/user_factory'
import { DateTime } from 'luxon'

test.group('data routes', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await db.from('account_member_resources').delete()
    await db.from('audit_entries').delete()
    await db.from('company_getting_started_dismissals').delete()
  })

  test('inactive export follows effective member role and a default read stays active-only', async ({
    client,
    assert,
    db: rows,
  }) => {
    const dataOwner = await seedDataOwner(true)
    await rows.assertHas('memberships', {
      user_id: dataOwner.id,
      scope_id: 'a-studio',
      role: 'owner',
      status: 'active',
    })
    const candidateId = seed().resources.find((row) => row.companyId === 'a-studio')!.id
    await db
      .from('resources')
      .where('id', candidateId)
      .update({ archived_at: new Date().toISOString() })
    for (const role of ['viewer', 'editor', 'admin', 'owner']) {
      await db
        .from('memberships')
        .where({ user_id: dataOwner.id, scope_id: 'a-studio' })
        .update({ role })
      const exported = await signedInAs(
        client.visit('api.company_export.show', { companyId: 'a-studio' }),
        dataOwner
      ).send()
      exported.assertStatus(200)
      const exportedData = (JSON.parse(exported.text()) as { data: ReturnType<typeof seed> }).data
      const exportedIds = exportedData.resources.map((row) => row.id)
      assert.equal(
        exportedIds.includes(candidateId),
        !['viewer', 'editor'].includes(role),
        `export inactive visibility for ${role}`
      )
      const active = await signedInAs(
        client.visit('api.planning.show', { companyId: 'a-studio' }),
        dataOwner
      ).send()
      active.assertStatus(200)
      const activePayload = active.body().data
      assert.equal(activePayload.content, 'full')
      if (activePayload.content !== 'full') continue
      const ids = activePayload.data.resources.map((row: { id: string }) => row.id)
      assert.isFalse(ids.includes(candidateId), role)
    }
  })

  test('example data requires Admin access', async ({ client }) => {
    const dataOwner = await seedDataOwner(false)
    const company = { ...seed().companies[0]!, id: 'a-example' }
    await insertProductRows('companies', [company])
    await grantDataOwner(dataOwner.id, company.id)
    for (const role of ['editor', 'admin']) {
      await db
        .from('memberships')
        .where({ user_id: dataOwner.id, scope_id: company.id })
        .update({ role })
      const response = await trusted(
        signedInAs(client.visit('api.example_data.store', { companyId: company.id }), dataOwner)
      )
        .json({})
        .send()
      response.assertStatus(role === 'editor' ? 403 : 201)
    }
  })

  test('inactive export includes archived rows but stays in one company', async ({
    client,
    assert,
  }) => {
    const dataOwner = await seedDataOwner(true)
    const candidates = await db
      .from('resources')
      .select('id')
      .where('company_id', 'a-studio')
      .limit(2)
    assert.lengthOf(candidates, 2)
    await db
      .from('resources')
      .whereIn(
        'id',
        candidates.map((row) => row.id)
      )
      .update({ archived_at: '2026-10-13T00:00:00.000Z' })
    const inactive = await signedInAs(
      client.visit('api.company_export.show', { companyId: 'a-studio' }),
      dataOwner
    ).send()
    inactive.assertStatus(200)
    const body = (JSON.parse(inactive.text()) as { data: ReturnType<typeof seed> }).data
    assert.isTrue(body.resources.every((row) => row.companyId === 'a-studio'))
    assert.isTrue(body.companies.every((row) => row.id === 'a-studio'))
    assert.includeMembers(
      body.resources.map((row) => row.id),
      candidates.map((row) => row.id)
    )
    assert.notProperty(body, 'memberships')
    assert.notProperty(body, 'invitations')
    assert.notProperty(body, 'companyJoinIntents')
  })

  test('planning read excludes inactive rows while owner export includes them', async ({
    client,
    assert,
  }) => {
    const dataOwner = await seedDataOwner(true)
    const candidate = await db
      .from('resources')
      .select('id')
      .where('company_id', 'a-studio')
      .first()
    await db
      .from('resources')
      .where('id', candidate.id)
      .update({ archived_at: '2026-10-13T00:00:00.000Z' })
    const fullResponse = await signedInAs(
      client.visit('api.company_export.show', { companyId: 'a-studio' }),
      dataOwner
    ).send()
    const activeResponse = await signedInAs(
      client.visit('api.planning.show', { companyId: 'a-studio' }),
      dataOwner
    ).send()
    const full = (JSON.parse(fullResponse.text()) as { data: ReturnType<typeof seed> }).data
    const activePayload = activeResponse.body().data
    assert.equal(activePayload.content, 'full')
    if (activePayload.content !== 'full') return
    const active = activePayload.data as ReturnType<typeof seed>
    assert.isAtMost(active.resources.length, full.resources.length)
    assert.include(
      full.resources.map((row) => row.id),
      candidate.id
    )
    assert.notInclude(
      active.resources.map((row) => row.id),
      candidate.id
    )
    assert.isTrue(active.resources.every((row) => row.archivedAt === null))
  })

  test('export excludes membership, invitation and session secrets', async ({ client, assert }) => {
    const dataOwner = await seedDataOwner(true)
    const stamp = '2026-10-13T00:00:00.000Z'
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    await db.transaction((trx) =>
      UserFactory.client(trx)
        .merge({
          id: 'u-export',
          email: 'secret.person@wayne.com',
          displayName: null,
          emailVerifiedAt: DateTime.fromISO(stamp),
        })
        .create()
    )
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: 'u-export',
      role: 'viewer',
      createdAt: stamp,
      updatedAt: stamp,
    }).create()
    await db.table('account_invitations').insert({
      email: 'secret.invited@wayne.com',
      role: 'viewer',
      token_hash: 'secret-invite-token-hash',
      expires_at: expiresAt,
      created_at: stamp,
      updated_at: stamp,
    })
    await db.table('account_sessions').insert({
      user_id: 'u-export',
      handle_hash: 'secret-session-handle-hash',
      created_at: stamp,
      last_seen_at: stamp,
      expires_at: expiresAt,
    })
    const result = await signedInAs(
      client.visit('api.company_export.show', { companyId: 'a-studio' }),
      dataOwner
    ).send()
    result.assertStatus(200)
    const exportedData = (JSON.parse(result.text()) as { data: ReturnType<typeof seed> }).data
    assert.isAbove(exportedData.resources.length, 0)
    const serialized = JSON.stringify(exportedData)
    for (const secret of [
      'secret.person@wayne.com',
      'secret-invite-token-hash',
      'secret.invited@wayne.com',
      'secret-session-handle-hash',
      'u-export',
    ])
      assert.notInclude(serialized, secret)
  })

  test('getting-started dismissal is monotonic, shared by company and isolated from another', async ({
    client,
    assert,
  }) => {
    const dataOwner = await seedDataOwner(true)
    const params = { companyId: 'a-studio' }
    const before = await signedInAs(
      client.visit('api.getting_started.show', params),
      dataOwner
    ).send()
    before.assertBodyContains({ data: { dismissed: false } })
    const written = await trusted(
      signedInAs(client.visit('api.getting_started.update', params), dataOwner)
    )
      .json({ dismissed: true })
      .send()
    assert.equal(written.status(), 200, JSON.stringify(written.body().data))
    const shared = await signedInAs(
      client.visit('api.getting_started.show', params),
      dataOwner
    ).send()
    const other = await signedInAs(
      client.visit('api.getting_started.show', { companyId: 'a-loft' }),
      dataOwner
    ).send()
    assert.equal(shared.body().data.dismissed, true)
    assert.equal(other.body().data.dismissed, false)
    const reverse = await trusted(
      signedInAs(client.visit('api.getting_started.update', params), dataOwner)
    )
      // Deliberately outside the generated body type, to reach the server's refusal.
      .json({ dismissed: false } as never)
      .send()
    reverse.assertStatus(422)
    const stillDismissed = await signedInAs(
      client.visit('api.getting_started.show', params),
      dataOwner
    ).send()
    assert.equal(stillDismissed.body().data.dismissed, true)
  })

  test('getting-started reports each milestone from the active company rows', async ({
    client,
    assert,
  }) => {
    const dataOwner = await seedDataOwner(true)
    const now = new Date().toISOString()
    const studio = (table: string) => db.from(table).where('company_id', 'a-studio')
    const read = async (companyId = 'a-studio') => {
      const reply = await signedInAs(
        client.visit('api.getting_started.show', { companyId }),
        dataOwner
      ).send()
      reply.assertStatus(200)
      // The generated reply type omits the nested steps interface; the route returns it.
      return (
        (reply.body() as { data: unknown }).data as {
          dismissed: boolean
          steps?: Record<string, boolean>
        }
      ).steps
    }
    const all = { person: true, client: true, project: true, activity: true, scheduled: true }
    const loft = await read('a-loft')
    assert.deepEqual(await read(), all)

    await studio('projects').update({ archived_at: now })
    assert.deepEqual(await read(), { ...all, project: false })
    await studio('projects').update({ archived_at: null })

    // A project under an archived client no longer counts, though the project itself is active.
    await studio('clients').update({ archived_at: now })
    assert.deepEqual(await read(), { ...all, client: false, project: false })
    await studio('clients').update({ archived_at: null })

    await studio('allocations').delete()
    assert.deepEqual(await read(), { ...all, scheduled: false })

    await studio('activities').update({ archived_at: now })
    assert.deepEqual(await read(), { ...all, scheduled: false, activity: false })

    await studio('resources').where('kind', 'person').update({ archived_at: now })
    assert.deepEqual(await read(), {
      ...all,
      scheduled: false,
      activity: false,
      person: false,
    })
    assert.deepEqual(await read('a-loft'), loft)
  })

  test('getting-started strips extra fields and reports missing companies', async ({
    client,
    assert,
  }) => {
    const dataOwner = await seedDataOwner(true)
    const params = { companyId: 'a-studio' }
    const extraFields = await trusted(
      signedInAs(client.visit('api.getting_started.update', params), dataOwner)
    )
      // Deliberately outside the generated body type, to reach the server's refusal.
      .json({ dismissed: true, extra: 'value' } as never)
      .send()
    extraFields.assertStatus(200)
    const saved = await signedInAs(
      client.visit('api.getting_started.show', params),
      dataOwner
    ).send()
    assert.equal(saved.body().data.dismissed, true)
    const invalid = await trusted(
      signedInAs(client.visit('api.getting_started.update', params), dataOwner)
    )
      // Deliberately outside the generated body type, to reach the server's refusal.
      .json({ dismissed: null } as never)
      .send()
    invalid.assertStatus(422)
    const stillDismissed = await signedInAs(
      client.visit('api.getting_started.show', params),
      dataOwner
    ).send()
    assert.equal(stillDismissed.body().data.dismissed, true)
    const missing = await signedInAs(
      client.visit('api.getting_started.show', { companyId: 'unknown' }),
      dataOwner
    ).send()
    missing.assertStatus(403)
  })

  test('example data inserts once and refuses a second request', async ({
    client,
    assert,
    cleanup,
    db: dbAssert,
  }) => {
    const pinned = env.get('CAPACITYLENS_FIXED_TODAY')
    cleanup(() => env.set('CAPACITYLENS_FIXED_TODAY', pinned ?? ''))
    env.set('CAPACITYLENS_FIXED_TODAY', '2026-06-03')
    const dataOwner = await seedDataOwner(false)
    const company = { ...seed().companies[0]!, id: 'a-example' }
    await insertProductRows('companies', [company])
    await grantDataOwner(dataOwner.id, company.id)
    const otherCompanyId = await createFixtureCompanyForOwner(
      dataOwner.id,
      'Stark Industries',
      'a-example-other'
    )
    const person = seed().resources.find((row) => row.kind === 'person')!
    await insertProductRows('resources', [
      { ...person, id: 'r-example-other', companyId: otherCompanyId, disciplineId: null },
    ])
    const otherBefore = await readState(otherCompanyId, true)
    const params = { companyId: 'a-example' }
    const first = await trusted(
      signedInAs(client.visit('api.example_data.store', params), dataOwner)
    )
      .json({})
      .send()
    assert.equal(first.status(), 201, JSON.stringify(first.body().data))
    assert.isAbove((first.body().data as { added: number }).added, 0)
    const { allocations } = await readState(company.id, true)
    assert.include(
      allocations.map((booking) => booking.startDate),
      '2026-06-01'
    )
    assert.deepEqual(await readState(otherCompanyId, true), otherBefore)
    const second = await trusted(
      signedInAs(client.visit('api.example_data.store', params), dataOwner)
    )
      .json({})
      .send()
    second.assertStatus(409)
    await dbAssert.assertHas(
      'audit_entries',
      { company_id: company.id, operation: 'exampleData' },
      1
    )
  })

  test('example data still loads after the demonstration date is cleared', async ({
    client,
    cleanup,
  }) => {
    const pinned = env.get('CAPACITYLENS_FIXED_TODAY')
    cleanup(() => env.set('CAPACITYLENS_FIXED_TODAY', pinned ?? ''))
    env.set('CAPACITYLENS_FIXED_TODAY', '')
    const owner = await seedDataOwner(false)
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Stark Industries', 'a-example')
    const response = await trusted(
      signedInAs(client.visit('api.example_data.store', { companyId }), owner)
    )
      .json({})
      .send()
    response.assertStatus(201)
  })

  test('example data refuses an existing active resource without changing it', async ({
    client,
    assert,
  }) => {
    const dataOwner = await seedDataOwner(false)
    const company = { ...seed().companies[0]!, id: 'a-example' }
    await insertProductRows('companies', [company])
    await grantDataOwner(dataOwner.id, company.id)
    const resource = {
      ...seed().resources[0]!,
      id: 'r-existing',
      companyId: company.id,
      disciplineId: null,
    }
    await insertProductRows('resources', [resource])
    const before = await readState(company.id, true)
    const response = await trusted(
      signedInAs(client.visit('api.example_data.store', { companyId: 'a-example' }), dataOwner)
    )
      .json({})
      .send()
    response.assertStatus(409)
    assert.deepEqual(await readState(company.id, true), before)
  })

  test('example data rejects archived-only work and unknown company', async ({ client }) => {
    const dataOwner = await seedDataOwner(false)
    const company = { ...seed().companies[0]!, id: 'a-example' }
    await insertProductRows('companies', [company])
    await grantDataOwner(dataOwner.id, company.id)
    const resource = {
      ...seed().resources[0]!,
      id: 'r-archived',
      companyId: company.id,
      disciplineId: null,
      archivedAt: new Date().toISOString(),
    }
    await insertProductRows('resources', [resource])
    const existing = await trusted(
      signedInAs(client.visit('api.example_data.store', { companyId: 'a-example' }), dataOwner)
    )
      .json({})
      .send()
    existing.assertStatus(409)
    const missing = await trusted(
      signedInAs(client.visit('api.example_data.store', { companyId: 'unknown' }), dataOwner)
    )
      .json({})
      .send()
    missing.assertStatus(403)
  })

  test('example data refuses existing client and project work', async ({ client }) => {
    for (const kind of ['client', 'project'] as const) {
      const dataOwner = await seedDataOwner(false)
      const company = { ...seed().companies[0]!, id: 'a-example' }
      await insertProductRows('companies', [company])
      await grantDataOwner(dataOwner.id, company.id)
      const clientRow = {
        ...seed().clients.find((row) => row.builtin !== true)!,
        id: 'c-example',
        companyId: company.id,
      }
      await insertProductRows('clients', [clientRow])
      if (kind === 'project') {
        const project = {
          ...seed().projects[0]!,
          id: 'p-example',
          companyId: company.id,
          clientId: clientRow.id,
        }
        await insertProductRows('projects', [project])
      }
      const result = await trusted(
        signedInAs(client.visit('api.example_data.store', { companyId: 'a-example' }), dataOwner)
      )
        .json({})
        .send()
      result.assertStatus(409)
    }
  })
})
