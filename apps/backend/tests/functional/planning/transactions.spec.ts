import type { ApiRequest } from '@japa/api-client'
import type { HttpContext } from '@adonisjs/core/http'
import { masqueradeAdmission } from '#tests/helpers/masquerade_admission'
import { requestBarrier } from '#tests/helpers/request_barrier'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { sessionCookieHeader } from '#tests/helpers/identities'
import db from '@adonisjs/lucid/services/db'
import env from '#start/env'
import { readState } from '#tests/helpers/state_fixture'
import {
  companyId,
  planningUrl,
  configureAuth,
  newAllocation,
  resetPlanningFixture,
  loginAsMember,
  signIn,
} from '#tests/helpers/planning/functional_helpers'
import { signedInAs, withSessionCookie } from '#tests/helpers/authenticated_data_fixture'
import { firstError } from '#tests/helpers/http_errors'

test.group('planning snapshot and commit boundaries', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetPlanningFixture()
  })

  test('an external commit waits for the planning snapshot, so access, revision and projection never mix', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie, userId } = await loginAsMember()
    const before = await readState(companyId, true)
    // Another process tries to commit while the planning read holds its snapshot. A connection in
    // this process could not stand in: a second SQLite copy does not see this process's locks.
    const externalCommit = () =>
      spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `import { DatabaseSync } from 'node:sqlite'
const [file, companyId, userId] = process.argv.slice(1)
const db = new DatabaseSync(file)
db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 0')
try {
  db.exec('BEGIN IMMEDIATE')
} catch {
  process.exit(3)
}
db.prepare('UPDATE companies SET name = ? WHERE id = ?').run('Wayne Revised', companyId)
db.prepare('UPDATE memberships SET role = ? WHERE user_id = ? AND scope_id = ?').run('viewer', userId, companyId)
db.prepare('INSERT INTO company_planning_revisions(company_id, revision) VALUES (?, 1) ON CONFLICT(company_id) DO UPDATE SET revision = 1').run(companyId)
db.exec('COMMIT')`,
          env.get('CAPACITYLENS_DB')!,
          companyId,
          userId,
        ],
        { stdio: ['ignore', 'ignore', 'inherit'] }
      ).status
    const knex = db.connection().getReadClient()
    let attempted: number | null = null
    const interleave = (_rows: unknown, query: { sql?: unknown }) => {
      if (
        attempted !== null ||
        typeof query.sql !== 'string' ||
        !query.sql.includes('company_planning_revisions') ||
        !query.sql.startsWith('select')
      )
        return
      attempted = externalCommit()
    }
    knex.on('query-response', interleave)
    try {
      const snapshot = await signedInAs<ApiRequest>(
        client.visit('api.planning.show', { companyId }),
        cookie
      ).send()
      snapshot.assertStatus(200)
      assert.equal(attempted, 3, 'the external writer waits for the snapshot')
      assert.equal(snapshot.body().data.revision, 0)
      assert.equal(snapshot.body().data.access.role, 'owner')
      assert.equal(snapshot.body().data.data.companies[0].name, before.companies[0]!.name)
    } finally {
      knex.off('query-response', interleave)
    }
    assert.equal(externalCommit(), 0)
    const current = await signedInAs<ApiRequest>(
      client.visit('api.planning.show', { companyId }),
      cookie
    ).send()
    current.assertStatus(200)
    assert.equal(current.body().data.revision, 1)
    assert.equal(current.body().data.access.role, 'viewer')
    assert.isFalse(current.body().data.access.canWrite)
    assert.equal(current.body().data.data.companies[0].name, 'Wayne Revised')
  })

  test('one allocation update reads the allocations table once', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const state = await readState(companyId, true)
    const stored = state.allocations[0]!
    const knex = db.connection().getReadClient()
    let reads = 0
    const count = (query: { sql?: unknown }) => {
      if (
        typeof query.sql === 'string' &&
        query.sql.startsWith('select') &&
        /from [`"]allocations[`"]/.test(query.sql)
      ) {
        reads++
      }
    }
    knex.on('query', count)
    try {
      const updated = await signedInAs(
        client.visit('api.planning_mutations.store', { companyId }),
        cookie
      )
        .json({
          mutationId: randomUUID(),
          baseRevision: 0,
          intent: {
            operation: 'allocation.update',
            id: stored.id,
            changes: { note: `${stored.note ?? ''} revised` },
          },
        })
        .send()
      updated.assertStatus(200)
    } finally {
      knex.off('query', count)
    }
    assert.equal(reads, 1)
  })

  test('a read naming the current revision queries no planning entity table', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const entityTables = [
      'allocations',
      'resources',
      'projects',
      'clients',
      'activities',
      'phases',
      'disciplines',
      'time_off',
      'closures',
    ]
    const queries: string[] = []
    const record = (query: { sql?: unknown }) => {
      if (typeof query.sql === 'string') queries.push(query.sql)
    }
    const clients = new Set([db.connection().getReadClient(), db.connection().getWriteClient()])
    for (const knex of clients) knex.on('query', record)
    cleanup(() => {
      for (const knex of clients) knex.off('query', record)
    })
    const read = async (query: Record<string, string | number>) => {
      queries.length = 0
      const response = await signedInAs(
        client.visit('api.planning.show', { companyId }).qs(query),
        cookie
      ).send()
      response.assertStatus(200)
      return { body: response.body().data, tables: listReadTables(queries) }
    }
    const listReadTables = (sql: string[]) =>
      entityTables.filter((table) =>
        sql.some((text) => new RegExp(`from [\`"]${table}[\`"]`).test(text))
      )

    // The capture sees every entity table when the rows are read.
    const full = await read({ ifRevision: 1 })
    assert.equal(full.body.content, 'full')
    assert.sameMembers(full.tables, entityTables)

    const unchanged = await read({ ifRevision: 0 })
    assert.equal(unchanged.body.content, 'unchanged')
    assert.deepEqual(unchanged.tables, [])
    assert.notProperty(unchanged.body, 'data')
    assert.equal(unchanged.body.companyId, companyId)
    assert.equal(unchanged.body.revision, 0)
    assert.equal(unchanged.body.access.role, 'owner')
    assert.equal(unchanged.body.today, full.body.today)
    // The company date needs only the company's time zone.
    assert.isTrue(
      queries.some((sql) => /select [`"]timezone[`"] from [`"]companies[`"]/.test(sql)),
      queries.join('\n')
    )
  })

  test('audit failure rolls back rows, revision and commitment identity together', async ({
    client,
    assert,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const before = await readState(companyId, true)
    const allocation = newAllocation(before)
    const mutationId = randomUUID()
    await db.rawQuery(
      "CREATE TEMP TRIGGER planning_audit_failure BEFORE INSERT ON audit_entries WHEN NEW.entity = 'planning' BEGIN SELECT RAISE(ABORT, 'test audit failure'); END"
    )
    try {
      const failed = await signedInAs(
        client.visit('api.planning_mutations.store', { companyId }),
        cookie
      )
        .json({
          mutationId,
          baseRevision: 0,
          intent: { operation: 'allocation.create', allocation },
        })
        .send()
      failed.assertStatus(500)
    } finally {
      await db.rawQuery('DROP TRIGGER planning_audit_failure')
    }
    assert.deepEqual(await readState(companyId, true), before)
    await dbAssert.assertMissing('company_planning_revisions', { company_id: companyId })
    await dbAssert.assertMissing('planning_mutations', { company_id: companyId })
  })

  test('concurrent non-conflicting creates commit independently while competing updates to the same row conflict', async ({
    client,
    assert,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const data = await readState(companyId, true)
    const allocations = [newAllocation(data), newAllocation(data)]
    const replies = await Promise.all(
      allocations.map((allocation) =>
        signedInAs(client.visit('api.planning_mutations.store', { companyId }), cookie)
          .json({
            mutationId: randomUUID(),
            baseRevision: 0,
            intent: { operation: 'allocation.create', allocation },
          })
          .send()
      )
    )
    assert.deepEqual(replies.map((reply) => reply.status()).sort(), [200, 200])
    await dbAssert.assertHas('planning_mutations', { company_id: companyId }, 2)
    assert.lengthOf(
      await db.from('allocations').whereIn(
        'id',
        allocations.map((row) => row.id)
      ),
      2
    )
    const current = await signedInAs(
      client.visit('api.planning.show', { companyId }),
      cookie
    ).send()
    const currentBody = current.body().data
    assert.equal(currentBody.revision, 2)
    assert.equal(currentBody.content, 'full')
    if (currentBody.content !== 'full') return

    const target = currentBody.data.allocations.find(
      (row: { id: string; updatedAt: string }) => row.id === allocations[0]!.id
    ) as { id: string; updatedAt: string }
    const competingUpdates = await Promise.all(
      [4, 6].map((hoursPerDay) =>
        signedInAs(client.visit('api.planning_mutations.store', { companyId }), cookie)
          .json({
            mutationId: randomUUID(),
            expectedUpdatedAt: target.updatedAt,
            intent: {
              operation: 'allocation.update',
              id: target.id,
              changes: { hoursPerDay },
            },
          })
          .send()
      )
    )
    assert.deepEqual(competingUpdates.map((reply) => reply.status()).sort(), [200, 409])
    assert.equal(
      firstError(competingUpdates.find((reply) => reply.status() === 409)!).code,
      'E_STALE_REVISION'
    )
  })

  test('unknown is compatible with a later commit and simultaneous duplicate requests commit once', async ({
    client,
    assert,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const mutationId = randomUUID()
    const allocation = newAllocation(await readState(companyId, true))
    const input = {
      mutationId,
      baseRevision: 0,
      intent: { operation: 'allocation.create', allocation },
    }
    const replies = await Promise.all(
      [1, 2].map(() =>
        signedInAs(client.visit('api.planning_mutations.store', { companyId }), cookie)
          .json(input as never)
          .send()
      )
    )
    assert.deepEqual(replies.map((reply) => reply.status()).sort(), [200, 409])
    assert.equal(
      firstError(replies.find((reply) => reply.status() === 409)!).code,
      'E_MUTATION_ID_REUSED'
    )
    await dbAssert.assertHas(
      'planning_mutations',
      { company_id: companyId, mutation_id: mutationId },
      1
    )
    await dbAssert.assertHas('allocations', { id: allocation.id }, 1)
  })

  test('read-only masquerade cannot gain planning write access', async ({
    client,
    assert,
    cleanup,
    db: dbAssert,
  }) => {
    configureAuth(cleanup)
    const owner = await signIn(client)
    const target = await loginAsMember('editor')
    const start = await withSessionCookie(
      client.visit('api.masquerade.store', { companyId }),
      owner.cookie
    )
      .json({ targetUserId: target.userId })
      .send()
    start.assertStatus(200)
    const snapshot = await withSessionCookie(
      client.visit('api.planning.show', { companyId }),
      owner.cookie
    ).send()
    snapshot.assertStatus(200)
    assert.equal(snapshot.body().data.access.effectiveActorId, target.userId)
    assert.isFalse(snapshot.body().data.access.canWrite)
    const allocation = newAllocation(await readState(companyId, true))
    const refused = await withSessionCookie(
      client.visit('api.planning_mutations.store', { companyId }),
      owner.cookie
    )
      .json({
        mutationId: randomUUID(),
        baseRevision: 0,
        intent: { operation: 'allocation.create', allocation },
      })
      .send()
    refused.assertStatus(403)
    await dbAssert.assertMissing('planning_mutations', { company_id: companyId })
  })
  for (const invalidation of [
    'actor membership',
    'target membership',
    'actor permission',
  ] as const) {
    test(`reports ${invalidation} loss during view-as as planning context loss`, async ({
      client,
      assert,
      cleanup,
      db: dbAssert,
    }) => {
      configureAuth(cleanup)
      const owner = await signIn(client)
      const target = await loginAsMember('editor')
      const started = await withSessionCookie(
        client.visit('api.masquerade.store', { companyId }),
        owner.cookie
      )
        .json({ targetUserId: target.userId })
        .send()
      started.assertStatus(200)
      const masqueradeToken = (
        (started.body() as { data: unknown }).data as { masqueradeToken: string }
      ).masqueradeToken
      const capturedPlanningRead = async () => {
        const response = await fetch(
          `http://127.0.0.1:${process.env.CAPACITYLENS_TEST_HTTP_PORT}${planningUrl}`,
          {
            headers: {
              'cookie': sessionCookieHeader(owner.cookie),
              'X-Masquerade-Context': masqueradeToken,
              'sec-fetch-site': 'same-origin',
            },
          }
        )
        return {
          status: response.status,
          body: (await response.json()) as {
            errors?: Array<{ code: string }>
            data?: { access?: { effectiveActorId?: string } }
          },
        }
      }
      const before = await capturedPlanningRead()
      assert.equal(before.status, 200)
      assert.equal(before.body.data?.access?.effectiveActorId, target.userId)
      await db
        .from('memberships')
        .where({
          scope_id: companyId,
          user_id: invalidation === 'target membership' ? target.userId : owner.userId,
        })
        .update(invalidation === 'actor permission' ? { role: 'editor' } : { status: 'suspended' })
      const lost = await capturedPlanningRead()
      assert.equal(lost.status, 409)
      assert.equal(lost.body.errors?.[0]?.code, 'E_MASQUERADE_CONTEXT_CHANGED')
      assert.isUndefined(lost.body.data)
      await dbAssert.assertMissing('planning_mutations', { company_id: companyId })
    })
  }
  for (const invalidation of [
    'actor membership',
    'target membership',
    'actor permission',
  ] as const) {
    test(`refuses ${invalidation} lost after planning admission without operator fallback`, async ({
      client,
      assert,
      cleanup,
      db: dbAssert,
    }) => {
      configureAuth(cleanup)
      const owner = await signIn(client)
      const target = await loginAsMember('editor')
      const started = await withSessionCookie(
        client.visit('api.masquerade.store', { companyId }),
        owner.cookie
      )
        .json({ targetUserId: target.userId })
        .send()
      started.assertStatus(200)
      const masqueradeToken = (started.body() as unknown as { data: { masqueradeToken: string } })
        .data.masqueradeToken
      const headers = {
        'cookie': sessionCookieHeader(owner.cookie),
        'X-Masquerade-Context': masqueradeToken,
        'sec-fetch-site': 'same-origin',
      }
      const url = `http://127.0.0.1:${process.env.CAPACITYLENS_TEST_HTTP_PORT}${planningUrl}`
      const control = await fetch(url, { headers, signal: AbortSignal.timeout(10000) })
      assert.equal(control.status, 200)
      assert.equal(
        ((await control.json()) as { data: { access: { effectiveActorId: string } } }).data.access
          .effectiveActorId,
        target.userId
      )
      const before = await readState(companyId, true)
      const revisions = await db.from('company_planning_revisions')
      const audits = await db.from('audit_entries')
      const service = await masqueradeAdmission()
      const original = service.resolve.bind(service)
      const barrier = requestBarrier()
      service.resolve = async (request: HttpContext) => {
        const resolved = await original(request)
        if (request.request.header('x-test-admission-pause') === 'access-loss')
          await barrier.pause()
        return resolved
      }
      const pending = fetch(url, {
        headers: { ...headers, 'x-test-admission-pause': 'access-loss' },
        signal: AbortSignal.timeout(10000),
      })
      try {
        await barrier.entered()
        await db
          .from('memberships')
          .where({
            scope_id: companyId,
            user_id: invalidation === 'target membership' ? target.userId : owner.userId,
          })
          .update(
            invalidation === 'actor permission' ? { role: 'editor' } : { status: 'suspended' }
          )
        barrier.release()
        const refused = await pending
        assert.equal(refused.status, 403)
        const body = (await refused.json()) as Record<string, unknown>
        assert.equal((body.errors as Array<{ code: string }>)[0]!.code, 'E_ACCOUNT_MEMBERSHIP_LOST')
        assert.isUndefined(body.data)
        assert.isUndefined(body.access)
        assert.deepEqual(await readState(companyId, true), before)
        assert.deepEqual(await db.from('company_planning_revisions'), revisions)
        assert.deepEqual(await db.from('audit_entries'), audits)
        await dbAssert.assertCount('planning_mutations', 0)
      } finally {
        barrier.release()
        service.resolve = original
        await pending
      }
    })
  }
})
