import { test } from '@japa/runner'
import { randomUUID } from 'node:crypto'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { replaceWithSeed } from '#tests/helpers/state_fixture'
import { seedDataOwner, signedInAs } from '#tests/helpers/authenticated_data_fixture'
import db from '@adonisjs/lucid/services/db'
import { securityHeaders } from '#tests/helpers/state/http_responses'

test.group('HTTP contract', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(() => replaceWithSeed())

  test('validates state queries and scopes the company read', async ({ client, assert }) => {
    const owner = await seedDataOwner(true)
    const empty = await signedInAs(client.visit('api.company_state.show'), owner).qs({
      companyId: '',
    })
    assert.equal(empty.status(), 422)
    assert.isNotEmpty((empty.body() as unknown as { errors: unknown[] }).errors)
    const missing = await signedInAs(client.visit('api.company_state.show'), owner)
    assert.equal(missing.status(), 422)
    const refusal = missing.body() as unknown as { errors: Array<{ field: string }> }
    assert.equal(refusal.errors[0]?.field, 'companyId')
    const repeated = await signedInAs(client.visit('api.company_state.show'), owner).unsafeQs(
      'companyId=a-studio&companyId=a-loft'
    )
    assert.equal(repeated.status(), 422)
    const whitespace = await signedInAs(client.visit('api.company_state.show'), owner).unsafeQs(
      'companyId=%20%20'
    )
    assert.equal(whitespace.status(), 422)
    assert.isNotEmpty((whitespace.body() as unknown as { errors: unknown[] }).errors)
    const invalidInactive = await signedInAs(client.visit('api.company_state.show'), owner).qs({
      companyId: 'a-studio',
      includeInactive: 'true',
    } as never)
    assert.equal(invalidInactive.status(), 422)
    assert.isNotEmpty((invalidInactive.body() as unknown as { errors: unknown[] }).errors)
    for (const query of [
      'companyId=a-studio&unknown=1',
      'companyId=a-studio&includeInactive=1&includeInactive=1',
      'companyId[unexpected]=1',
    ]) {
      const invalid = await signedInAs(client.visit('api.company_state.show'), owner).unsafeQs(
        query
      )
      invalid.assertStatus(422)
      assert.isNotEmpty((invalid.body() as unknown as { errors: unknown[] }).errors)
    }
    const scoped = await signedInAs(client.visit('api.company_state.show'), owner).qs({
      companyId: 'a-studio',
    })
    assert.equal(scoped.status(), 200)
    assert.deepEqual(
      scoped.body().data.companies.map(({ id }: { id: string }) => id),
      ['a-studio']
    )
    for (const key of [
      'clients',
      'disciplines',
      'projects',
      'phases',
      'resources',
      'activities',
      'allocations',
      'timeOff',
      'closures',
    ])
      assert.isTrue(
        ((scoped.body() as { data: unknown }).data as Record<string, { companyId: string }[]>)[
          key
        ].every(({ companyId }: { companyId: string }) => companyId === 'a-studio'),
        key
      )
  })

  test('sets security headers on successful and early error responses', async ({
    client,
    assert,
  }) => {
    for (const response of [
      await client.visit('health_checks.live'),
      await client
        .visit('api.session.store')
        .header('content-type', 'application/json')
        .setup((request) => {
          request.request.send('{')
        }),
    ]) {
      for (const header of securityHeaders) assert.isString(response.header(header), header)
      assert.equal(response.header('cache-control'), 'no-store')
      assert.equal(response.header('pragma'), 'no-cache')
      assert.equal(response.header('x-content-type-options'), 'nosniff')
      assert.equal(response.header('x-frame-options'), 'DENY')
    }
  })

  test('reflects only allowed credentialed CORS origins and gates unsafe cross-site writes', async ({
    client,
    assert,
  }) => {
    const owner = await seedDataOwner(true)
    const allowed = 'http://localhost:5173'
    const accepted = await signedInAs(client.visit('health_checks.live'), owner).header(
      'origin',
      allowed
    )
    assert.equal(accepted.header('access-control-allow-origin'), allowed)
    assert.equal(accepted.header('access-control-allow-credentials'), 'true')

    const disallowed = await signedInAs(client.visit('health_checks.live'), owner).header(
      'origin',
      'https://attacker.example'
    )
    assert.isUndefined(disallowed.header('access-control-allow-origin'))
    assert.isUndefined(disallowed.header('access-control-allow-credentials'))
    assert.equal(disallowed.status(), 200)

    const preflight = await signedInAs(
      client.options('/api/v1/companies/a-studio/planning/mutations'),
      owner
    )
      .header('origin', allowed)
      .header('access-control-request-method', 'POST')
      .header('access-control-request-headers', 'content-type')
    assert.equal(preflight.status(), 204)
    assert.equal(preflight.header('access-control-allow-origin'), allowed)
    assert.equal(preflight.header('access-control-allow-credentials'), 'true')

    const planning = await signedInAs(
      client.visit('api.planning.show', { companyId: 'a-studio' }),
      owner
    )
    assert.equal(planning.status(), 200)
    const write = {
      mutationId: randomUUID(),
      baseRevision: (planning.body().data as { revision: number }).revision,
      intent: {
        operation: 'catalogue.create' as const,
        entity: {
          entity: 'disciplines' as const,
          id: randomUUID(),
          fields: { name: 'Planning', color: '#2d75da' },
        },
      },
    }
    const allowedWrite = await signedInAs(
      client.visit('api.planning_mutations.store', { companyId: 'a-studio' }),
      owner
    )
      .header('origin', allowed)
      .header('sec-fetch-site', 'cross-site')
      .json(write)
    assert.equal(allowedWrite.status(), 200)

    const disallowedWrite = await signedInAs(
      client.visit('api.planning_mutations.store', { companyId: 'a-studio' }),
      owner
    )
      .header('origin', 'https://attacker.example')
      .header('sec-fetch-site', 'cross-site')
      .json(write)
    assert.equal(disallowedWrite.status(), 403)
    assert.deepEqual(disallowedWrite.body(), {
      errors: [{ code: 'E_ORIGIN_GUARD_REJECTED', message: 'Cross-site request rejected.' }],
    })
    assert.equal(disallowedWrite.header('x-content-type-options'), 'nosniff')
    assert.equal(disallowedWrite.header('x-frame-options'), 'DENY')

    const originlessCrossSite = await signedInAs(
      client.visit('api.planning_mutations.store', { companyId: 'a-studio' }),
      owner
    )
      .header('sec-fetch-site', 'cross-site')
      .json(write)
    assert.equal(originlessCrossSite.status(), 403)

    const tlsTerminatedOtherHost = await signedInAs(
      client.visit('api.planning_mutations.store', { companyId: 'a-studio' }),
      owner
    )
      .header('host', 'capacity.example.com')
      .header('origin', 'https://other.example.com')
      .json(write)
    assert.equal(tlsTerminatedOtherHost.status(), 403)
    assert.deepEqual(tlsTerminatedOtherHost.body(), {
      errors: [{ code: 'E_ORIGIN_GUARD_REJECTED', message: 'Cross-site request rejected.' }],
    })
  })

  test('diagnostics preserves the unavailable database projection', async ({ client, assert }) => {
    const owner = await seedDataOwner(true)
    const record = await db.from('adonis_schema').orderBy('id').first()
    await db.from('adonis_schema').where('id', record!.id).delete()
    try {
      const response = await signedInAs(client.visit('api.diagnostics.show'), owner)
      assert.equal(response.status(), 503)
      assert.deepEqual(response.body(), {
        server: {
          connectivity: 'ok',
          database: { status: 'unavailable' },
          schema: { migration: null },
          backup: { newestBackupAt: null },
        },
      })
    } finally {
      await db.table('adonis_schema').insert(record!)
    }
  })
})
