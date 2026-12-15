import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import { freshDatabase } from '#tests/helpers/fresh_database'
import db from '@adonisjs/lucid/services/db'
import type { ResolvedContext } from '@kevinjohn/adonisjs-masquerade'
import { errors as masqueradeErrors } from '@kevinjohn/adonisjs-masquerade'
import { resetState } from '#tests/helpers/state_fixture'
import { createFixtureCompanyForOwner } from '#tests/helpers/authenticated_data_fixture'
import {
  clearIdentities,
  createIdentity,
  signInThroughRoute,
  signUpAndInThroughRoute,
} from '#tests/helpers/identities'
import { requestBarrier } from '#tests/helpers/request_barrier'
import { masqueradeAdmission } from '#tests/helpers/masquerade_admission'
import app from '@adonisjs/core/services/app'
import { MasqueradeModeService } from '#services/auth/masquerade_mode_service'
import { ClientFactory } from '#database/factories/client_factory'
import { CompanyFactory } from '#database/factories/company_factory'
import type { ApiRequest } from '@japa/api-client'
import User from '#models/user'
import { StorageMaintenanceService } from '#services/storage_maintenance_service'
import { UserFactory } from '#database/factories/user_factory'
import { DateTime } from 'luxon'
import { firstError } from '#tests/helpers/http_errors'
import ace from '@adonisjs/core/services/ace'
import router from '@adonisjs/core/services/router'
import { execCommand } from '#tests/helpers/auth/commands'

test.group('native read-only masquerade', (group) => {
  const storageMaintenance = new StorageMaintenanceService()

  const password = 'batman-secret-2026'

  /**
   * Signs `request` in with a sign-in's session `cookie`, for tests that depend on that one sign-in,
   * and sends the masquerade context when given. Unlike `withSessionCookie` it sends no context of
   * its own, so a test controls exactly which context token a request carries.
   */
  function asSession<T extends ApiRequest>(request: T, cookie: string, context?: string): T {
    const signedIn = request.setup((prepared) => {
      prepared.withCookie('adonis-session', cookie)
    })
    return context ? signedIn.header('X-Masquerade-Context', context) : signedIn
  }

  /**
   * Signs `request` in as `user` with `loginAs`, and sends the masquerade context when given.
   * Unlike `signedInAs` it sends no context of its own, for the same reason as `asSession`.
   */
  function asUser<T extends ApiRequest>(request: T, user: User, context?: string): T {
    const signedIn = request.loginAs(user)
    return context ? signedIn.header('X-Masquerade-Context', context) : signedIn
  }

  /** A verified identity with no password, made by the model factory once a company exists. */
  function verifiedIdentity(email: string, displayName: string) {
    return db.transaction((trx) =>
      UserFactory.client(trx)
        .merge({ email, displayName, emailVerifiedAt: DateTime.now() })
        .create()
    )
  }

  async function masqueradeToken(client: any, cookie: string) {
    const response = await asSession(client.visit('api.masquerade.show'), cookie).send()
    response.assertStatus(200)
    const token = response.body().data?.masqueradeToken
    if (typeof token !== 'string') throw new Error('Masquerade context token was not returned.')
    return token
  }

  async function startView(client: any, cookie: string, targetUserId: string) {
    const token = await masqueradeToken(client, cookie)
    return asSession(
      client
        .visit('api.masquerade.store', { companyId: 'a-studio' })
        .header('sec-fetch-site', 'same-origin'),
      cookie,
      token
    )
      .json({ targetUserId })
      .send()
  }

  async function fixture(client: any, targetRole: 'viewer' | 'editor' | 'admin' = 'viewer') {
    const owner = await signUpAndInThroughRoute(client, {
      email: 'bruce.wayne@wayne.example',
      password,
      name: 'Bruce Wayne',
    })
    owner.assertStatus(200)
    const cookie = owner.cookie('adonis-session')!.value as string
    const ownerId = String((owner.body().data as { user: { id: string } }).user.id)
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', 'a-studio')
    const { id: targetId } = await verifiedIdentity('clark.kent@wayne.example', 'Clark Kent')
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: targetId,
      role: targetRole,
    }).create()
    return { cookie, ownerId, targetId, owner: await User.findOrFail(ownerId) }
  }

  /** `fixture` with the signed-in viewer as an Admin under a separate company Owner, Diana Prince. */
  async function adminFixture(client: any, targetRole: 'viewer' | 'editor' | 'admin' = 'editor') {
    const { cookie, ownerId: adminId, targetId, owner } = await fixture(client, targetRole)
    const { id: companyOwnerId } = await verifiedIdentity(
      'diana.prince@themyscira.example',
      'Diana Prince'
    )
    await MembershipFactory.merge({ scopeId: 'a-studio', userId: companyOwnerId }).create()
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: adminId })
      .update({ role: 'admin' })
    return { cookie, adminId, companyOwnerId, targetId, owner }
  }

  /** Makes the target the Owner of a-studio and the former Owner an Admin, as a transfer would. */
  async function promoteToOwner(targetId: string, formerOwnerId: string) {
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: formerOwnerId })
      .update({ role: 'admin' })
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: targetId })
      .update({ role: 'owner' })
  }

  const privateClientName = 'Wayne Confidential Client'

  /** A private a-studio client whose real name only an effective Owner receives. */
  async function insertPrivateClient() {
    await ClientFactory.merge({
      companyId: 'a-studio',
      name: privateClientName,
      codeName: 'Nightwing',
      color: '#123456',
      isPrivate: true,
    }).create()
  }

  async function endView(client: any, cookie: string) {
    const token = await masqueradeToken(client, cookie)
    const ended = await asSession(
      client.visit('api.masquerade.destroy').header('sec-fetch-site', 'same-origin'),
      cookie,
      token
    )
      .json({ token, reason: 'explicit' })
      .send()
    ended.assertStatus(200)
  }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
  })

  test('requires the current context for idle writes and refuses writes in view mode', async ({
    client,
    assert,
  }) => {
    const { cookie, targetId, owner } = await fixture(client)
    const missing = await asUser(
      client
        .visit('api.masquerade.store', { companyId: 'a-studio' })
        .header('sec-fetch-site', 'same-origin'),
      owner
    )
      .json({ targetUserId: targetId })
      .send()
    missing.assertStatus(428)
    assert.equal(firstError(missing).code, 'E_MASQUERADE_CONTEXT_REQUIRED')

    const idleToken = await masqueradeToken(client, cookie)
    const stale = await asUser(
      client
        .visit('api.masquerade.store', { companyId: 'a-studio' })
        .header('sec-fetch-site', 'same-origin'),
      owner,
      `0.${'0'.repeat(64)}`
    )
      .json({ targetUserId: targetId })
      .send()
    stale.assertStatus(409)
    assert.equal(firstError(stale).code, 'E_MASQUERADE_CONTEXT_CHANGED')

    const started = await asUser(
      client
        .visit('api.masquerade.store', { companyId: 'a-studio' })
        .header('sec-fetch-site', 'same-origin'),
      owner,
      idleToken
    )
      .json({ targetUserId: targetId })
      .send()
    started.assertStatus(200)
    const mode = (started.body() as { data: unknown }).data as { masqueradeToken: string }
    const capturedIdleStart = await asUser(
      client
        .visit('api.masquerade.store', { companyId: 'a-studio' })
        .header('sec-fetch-site', 'same-origin'),
      owner,
      idleToken
    )
      .json({ targetUserId: targetId })
      .send()
    capturedIdleStart.assertStatus(409)
    assert.equal(firstError(capturedIdleStart).code, 'E_MASQUERADE_CONTEXT_CHANGED')
    const write = await asUser(
      client
        .visit('api.getting_started.update', { companyId: 'a-studio' })
        .header('sec-fetch-site', 'same-origin'),
      owner,
      mode.masqueradeToken
    )
      .json({} as never)
      .send()
    write.assertStatus(403)
    assert.equal(firstError(write).code, 'E_MASQUERADE_ACTION_BLOCKED')
  })

  test('refuses every member write without the current context', async ({ client, assert }) => {
    const { owner } = await fixture(client)
    // The member writes are the unsafe routes behind the view-as guard, as the package reports them.
    ace.ui.switchMode('raw')
    ace.ui.logger.flushLogs()
    const command = await execCommand('masquerade:routes', [])
    command.assertSucceeded()
    const writes = ace.ui.logger
      .getLogs()
      .flatMap((log) => log.message.split('\n'))
      .map((line) => line.trim().replace(/\s+/g, ' '))
      .filter((line) => line.endsWith(' [BUSINESS MUTATION]'))
    assert.isAbove(writes.length, 0)
    const routes = Object.values(router.toJSON()).flat()
    const stale = `0.${'0'.repeat(64)}`
    for (const line of writes) {
      const [methods, pattern] = line.split(' ') as [string, string]
      const name = routes.find(
        (route) => route.pattern === pattern && route.methods.join(',') === methods
      )?.name
      assert.isString(name, line)
      const params = Object.fromEntries(
        [...pattern.matchAll(/:(\w+)/g)].map(([, param]) => [param, 'a-studio'])
      )
      for (const [context, status, code] of [
        [undefined, 428, 'E_MASQUERADE_CONTEXT_REQUIRED'],
        [stale, 409, 'E_MASQUERADE_CONTEXT_CHANGED'],
      ] as const) {
        const response = await asUser(
          client.visit(name as never, params as never).header('sec-fetch-site', 'same-origin'),
          owner,
          context
        )
          .json({} as never)
          .send()
        assert.equal(response.status(), status, line)
        assert.equal(firstError(response).code, code, line)
      }
    }
  })

  for (const { label, role, canSeeTimeOffNote } of [
    { label: 'an Editor', role: 'editor', canSeeTimeOffNote: false },
    { label: 'an Admin', role: 'admin', canSeeTimeOffNote: true },
  ] as const) {
    test(`sends only the read key and the target flags while viewing ${label}`, async ({
      client,
      assert,
    }) => {
      const { cookie, targetId, owner } = await fixture(client, role)
      const started = await startView(client, cookie, targetId)
      started.assertStatus(200)
      const grantOf = (body: Record<string, unknown>) => ({
        effectiveRole: body.effectiveRole,
        permissions: body.permissions,
        canSeePrivateNames: body.canSeePrivateNames,
        canSeeTimeOffNote: body.canSeeTimeOffNote,
      })
      const readOnly = {
        effectiveRole: role,
        permissions: ['planning:read'],
        canSeePrivateNames: false,
        canSeeTimeOffNote,
      }
      assert.deepEqual(grantOf(started.body().data), readOnly)
      const { startedAt, expiresAt } = started.body().data as {
        startedAt: string
        expiresAt: string
      }
      // config/masquerade.ts sets durationSeconds: 900; the package derives the expiry from it.
      assert.equal(Date.parse(expiresAt) - Date.parse(startedAt), 900_000)
      const status = await asUser(
        client.visit('api.masquerade.show').qs({ companyId: 'a-studio' }),
        owner
      ).send()
      status.assertStatus(200)
      const statusBody = status.body() as unknown as { data: Record<string, unknown> }
      assert.isTrue(statusBody.data.active)
      assert.deepEqual(grantOf(statusBody.data), readOnly)
    })
  }

  test('rejects planning reads carrying a context from before a remote mode change', async ({
    client,
    assert,
  }) => {
    const { cookie, targetId } = await fixture(client)
    const secondSession = await signInThroughRoute(client, 'bruce.wayne@wayne.example', password)
    const idleToken = await masqueradeToken(client, cookie)

    const started = await startView(client, secondSession.cookie, targetId)
    started.assertStatus(200)
    const activeToken = (started.body().data as { masqueradeToken: string }).masqueradeToken

    const staleIdleRead = await asSession(
      client.visit('api.planning.show', { companyId: 'a-studio' }),
      cookie,
      idleToken
    ).send()
    staleIdleRead.assertStatus(409)
    assert.deepEqual(staleIdleRead.body(), {
      errors: [{ code: 'E_MASQUERADE_CONTEXT_CHANGED', message: 'Masquerade context changed' }],
    })

    const stopped = await asSession(
      client.visit('api.masquerade.destroy').header('sec-fetch-site', 'same-origin'),
      secondSession.cookie,
      activeToken
    )
      .json({ token: activeToken, reason: 'explicit' })
      .send()
    stopped.assertStatus(200)

    const staleActiveRead = await asSession(
      client.visit('api.planning.show', { companyId: 'a-studio' }),
      cookie,
      activeToken
    ).send()
    staleActiveRead.assertStatus(409)
    assert.deepEqual(staleActiveRead.body(), {
      errors: [{ code: 'E_MASQUERADE_CONTEXT_CHANGED', message: 'Masquerade context changed' }],
    })
  })

  test('returns a flat product error when a package storage error escapes middleware', async ({
    client,
    assert,
  }) => {
    const { owner } = await fixture(client)
    const service = await masqueradeAdmission()
    const serviceWithTestFailure = service as unknown as {
      resolve(request: HttpContext): Promise<ResolvedContext>
    }
    const originalResolve = service.resolve.bind(service)
    const failure = new masqueradeErrors.E_MASQUERADE_UNAVAILABLE()
    serviceWithTestFailure.resolve = async () => {
      throw failure
    }
    try {
      const response = await asUser(
        client.visit('api.planning.show', { companyId: 'a-studio' }),
        owner
      ).send()
      response.assertStatus(503)
      assert.deepEqual(response.body(), {
        errors: [{ code: 'E_MASQUERADE_UNAVAILABLE', message: 'Masquerade is unavailable' }],
      })
    } finally {
      serviceWithTestFailure.resolve = originalResolve
    }
  })

  test('keeps a captured active projection read-only after a concurrent stop', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie: sessionCookie, targetId, owner } = await fixture(client)
    const started = await startView(client, sessionCookie, targetId)
    started.assertStatus(200)
    const activeToken = (started.body().data as { masqueradeToken: string }).masqueradeToken
    const service = await masqueradeAdmission()
    const serviceWithTestGate = service as unknown as {
      resolve(request: HttpContext): Promise<ResolvedContext>
    }
    const originalResolve = service.resolve.bind(service)
    const gate = requestBarrier()
    serviceWithTestGate.resolve = async (request) => {
      const resolved = await originalResolve(request)
      if (request.request.header('x-test-admission-pause') === 'active') {
        await gate.pause()
      }
      return resolved
    }

    try {
      const pendingWrite = asUser(
        client
          .visit('api.getting_started.update', { companyId: 'a-studio' })
          .header('sec-fetch-site', 'same-origin')
          .header('x-test-admission-pause', 'active'),
        owner,
        activeToken
      )
        .json({ dismissed: true })
        .send()
      await gate.entered()
      const stopped = await asUser(
        client.visit('api.masquerade.destroy').header('sec-fetch-site', 'same-origin'),
        owner,
        activeToken
      )
        .json({ token: activeToken, reason: 'explicit' })
        .send()
      stopped.assertStatus(200)
      gate.release()
      const refused = await pendingWrite
      refused.assertStatus(403)
      assert.equal(firstError(refused).code, 'E_MASQUERADE_ACTION_BLOCKED')
      await dbAssert.assertMissing('company_getting_started_dismissals', { company_id: 'a-studio' })
    } finally {
      gate.release()
      serviceWithTestGate.resolve = originalResolve
    }
  })

  test('uses the target role for reads, real actor for audit, and explicit end restores access', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie, ownerId, targetId, owner } = await fixture(client)
    await ClientFactory.merge({
      companyId: 'a-studio',
      name: 'Wayne Confidential Client',
      codeName: 'Nightwing',
      color: '#123456',
      isPrivate: true,
    }).create()
    const ownerRead = await asUser(
      client.visit('api.company_state.show').qs({ companyId: 'a-studio' }),
      owner
    ).send()
    ownerRead.assertStatus(200)
    assert.include(JSON.stringify(ownerRead.body().data), 'Wayne Confidential Client')
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    const state = started.body().data as {
      companyId: string
      companyName: string | null
      targetUserId: string
      effectiveRole: string
      token: string
      masqueradeToken: string
      expiresAt: string
    }
    assert.equal(state.companyId, 'a-studio')
    assert.equal(state.companyName, 'Wayne Enterprises')
    assert.equal(state.targetUserId, targetId)
    assert.equal(state.effectiveRole, 'viewer')
    assert.equal(state.masqueradeToken, state.token)
    assert.isAbove(Date.parse(state.expiresAt), Date.now())
    const projected = await asUser(
      client.visit('api.planning.show', { companyId: 'a-studio' }),
      owner
    ).send()
    projected.assertStatus(200)
    const status = await asUser(client.visit('api.masquerade.show'), owner).send()
    status.assertStatus(200)
    // Raw query strings, so the empty and repeated values reach the server as written.
    for (const query of ['companyId=', 'companyId=a-studio&companyId=a-loft']) {
      const malformed = await asUser(
        client.visit('api.masquerade.show').unsafeQs(query),
        owner
      ).send()
      malformed.assertStatus(422)
      assert.equal(
        (malformed.body() as unknown as { errors: Array<{ field: string }> }).errors[0]?.field,
        'companyId'
      )
    }
    const active = status.body()!.data as {
      active: boolean
      companyName: string | null
      actor: { id: string; email: string }
      masqueradeToken: string
      expiresAt: string
    }
    assert.isTrue(active.active)
    assert.equal(active.companyName, 'Wayne Enterprises')
    assert.equal(active.actor.id, ownerId)
    assert.equal(active.actor.email, 'bruce.wayne@wayne.example')
    assert.equal(active.masqueradeToken, state.masqueradeToken)
    assert.equal(active.expiresAt, state.expiresAt)
    const secondSession = await signInThroughRoute(client, 'bruce.wayne@wayne.example', password)
    const secondStatus = await asSession(
      client.visit('api.masquerade.show'),
      secondSession.cookie
    ).send()
    secondStatus.assertStatus(200)
    assert.isTrue((secondStatus.body()!.data as { active: boolean }).active)
    assert.equal(
      (secondStatus.body()!.data as { masqueradeToken: string }).masqueradeToken,
      state.masqueradeToken
    )
    const secondProjected = await asSession(
      client.visit('api.planning.show', { companyId: 'a-studio' }),
      secondSession.cookie
    ).send()
    secondProjected.assertStatus(200)
    const anonymiseAudits = await db.from('audit_entries').where('operation', 'anonymise')
    const auditCount = anonymiseAudits.length
    const deniedAnonymise = await asUser(
      client
        .visit('api.resource_anonymisations.store', { companyId: 'a-studio', id: 'unavailable' })
        .header('sec-fetch-site', 'same-origin'),
      owner,
      state.masqueradeToken
    )
      .json({})
      .send()
    deniedAnonymise.assertStatus(403)
    await dbAssert.assertHas('audit_entries', { operation: 'anonymise' }, auditCount)
    const read = await asUser(
      client.visit('api.company_state.show').qs({ companyId: 'a-studio' }),
      owner
    ).send()
    read.assertStatus(200)
    assert.notInclude(JSON.stringify(read.body().data), 'Wayne Confidential Client')
    assert.include(JSON.stringify(read.body().data), 'Nightwing')
    const inactiveExport = await asUser(
      client.visit('api.company_state.show').qs({ companyId: 'a-studio', includeInactive: '1' }),
      owner
    ).send()
    inactiveExport.assertStatus(403)
    const foreign = await asUser(
      client.visit('api.company_state.show').qs({ companyId: 'a-loft' }),
      owner
    ).send()
    foreign.assertStatus(403)
    const directory = await asUser(client.visit('api.companies.index'), owner).send()
    directory.assertStatus(403)
    assert.equal(firstError(directory).code, 'E_MASQUERADE_ACTION_BLOCKED')
    await dbAssert.assertHas('masquerade_events', { kind: 'started', actor_id: ownerId })

    const ended = await asUser(
      client.visit('api.masquerade.destroy').header('sec-fetch-site', 'same-origin'),
      owner,
      state.masqueradeToken
    )
      .json({ token: state.token, reason: 'explicit' })
      .send()
    ended.assertStatus(200)
    assert.isFalse((ended.body()!.data as { active: boolean }).active)
    const capturedActiveStart = await asUser(
      client
        .visit('api.masquerade.store', { companyId: 'a-studio' })
        .header('sec-fetch-site', 'same-origin'),
      owner,
      state.masqueradeToken
    )
      .json({ targetUserId: targetId })
      .send()
    capturedActiveStart.assertStatus(409)
    assert.equal(firstError(capturedActiveStart).code, 'E_MASQUERADE_CONTEXT_CHANGED')
    const after = await asUser(client.visit('api.companies.index'), owner).send()
    after.assertStatus(200)
    await dbAssert.assertHas('masquerade_events', { kind: 'stopped', actor_id: ownerId })
  })

  test('refuses unsafe and auth routes while viewing, and answers unknown routes with 404', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie, targetId, owner } = await fixture(client, 'editor')
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    assert.equal((started.body().data as { effectiveRole: string }).effectiveRole, 'editor')
    const editorRead = await asUser(
      client.visit('api.company_state.show').qs({ companyId: 'a-studio' }),
      owner
    ).send()
    editorRead.assertStatus(200)
    const examples = [
      asUser(
        client
          .visit('api.getting_started.update', { companyId: 'a-studio' })
          .header('sec-fetch-site', 'same-origin'),
        owner,
        (started.body().data as { masqueradeToken: string }).masqueradeToken
      ).json({} as never),
      asUser(
        client.post('/api/v1/no-such-route').header('sec-fetch-site', 'same-origin'),
        owner,
        (started.body().data as { masqueradeToken: string }).masqueradeToken
      ).json({}),
      asUser(
        client.post('/api/v1/masquerade').header('sec-fetch-site', 'same-origin'),
        owner,
        (started.body().data as { masqueradeToken: string }).masqueradeToken
      ).json({}),
      asUser(
        client.post('/no-such-route').header('sec-fetch-site', 'same-origin'),
        owner,
        (started.body().data as { masqueradeToken: string }).masqueradeToken
      ).json({}),
      asUser(
        client.visit('api.session.store').header('sec-fetch-site', 'same-origin'),
        owner,
        (started.body().data as { masqueradeToken: string }).masqueradeToken
      ).json({} as never),
      asUser(
        client.post('/api/v1/auth/register').header('sec-fetch-site', 'same-origin'),
        owner,
        (started.body().data as { masqueradeToken: string }).masqueradeToken
      ).json({}),
      asUser(client.visit('api.session.show'), owner),
      asUser(client.visit('api.members.index', { companyId: 'a-studio' }), owner),
      asUser(client.visit('api.diagnostics.show'), owner),
    ]
    // Masquerade route rules run after route matching, so a write to a path with no route is a 404 (#1865).
    const expectedStatuses = [403, 404, 404, 404, 403, 404, 403, 403, 403]
    for (const [index, request] of examples.entries()) {
      const response = await request.send()
      response.assertStatus(expectedStatuses[index]!)
      if (expectedStatuses[index] === 403)
        assert.equal(firstError(response).code, 'E_MASQUERADE_ACTION_BLOCKED')
    }
    const malformed = await asUser(
      client
        .visit('api.getting_started.update', { companyId: 'a-studio' })
        .header('sec-fetch-site', 'same-origin')
        .header('content-type', 'application/json'),
      owner,
      (started.body().data as { masqueradeToken: string }).masqueradeToken
    ).setup((request) => {
      request.request.send('{')
    })
    // The body parser runs before the masquerade route rules, so a malformed write is refused as malformed.
    malformed.assertStatus(400)
    await dbAssert.assertMissing('company_getting_started_dismissals', { company_id: 'a-studio' })
    const signedOut = await asSession(
      client.visit('api.session.destroy').header('sec-fetch-site', 'same-origin'),
      cookie
    )
      .json({})
      .send()
    signedOut.assertStatus(200)
    await dbAssert.assertHas(
      'masquerade_modes',
      {
        actor_id: (started.body().data as { actor: { id: string } }).actor?.id,
        state: 'active',
      },
      1
    )
  })

  test('reports the active view where it holds when another company is requested', async ({
    client,
    assert,
  }) => {
    const { cookie, ownerId, targetId, owner } = await fixture(client)
    await createFixtureCompanyForOwner(ownerId, 'Stark Industries', 'a-loft')
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    const elsewhere = await asUser(
      client.visit('api.masquerade.show').qs({ companyId: 'a-loft' }),
      owner
    ).send()
    elsewhere.assertStatus(200)
    const body = (elsewhere.body() as { data: unknown }).data as {
      active: boolean
      companyId: string
      companyName: string | null
      targetUserId: string
      masqueradeToken: string
    }
    assert.isTrue(body.active)
    assert.equal(body.companyId, 'a-studio')
    assert.equal(body.companyName, 'Wayne Enterprises')
    assert.equal(body.targetUserId, targetId)
    assert.equal(
      body.masqueradeToken,
      (started.body().data as { masqueradeToken: string }).masqueradeToken
    )
  })

  test('rejects self, inactive target, and malformed session access', async ({
    client,
    assert,
  }) => {
    const { cookie, ownerId, targetId } = await fixture(client)
    const self = await startView(client, cookie, ownerId)
    self.assertStatus(422)
    assert.deepEqual(self.body(), {
      errors: [{ code: 'E_MASQUERADE_INVALID_INPUT', message: 'Invalid masquerade input' }],
    })
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: targetId })
      .update({ status: 'suspended' })
    const inactive = await startView(client, cookie, targetId)
    inactive.assertStatus(403)
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: targetId })
      .update({ status: 'active' })
    await CompanyFactory.merge({
      id: 'a-loft',
      name: 'Stark Industries',
      color: '#123456',
    }).create()
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: targetId })
      .update({ scope_id: 'a-loft' })
    const foreign = await startView(client, cookie, targetId)
    foreign.assertStatus(403)
    await db
      .from('memberships')
      .where({ scope_id: 'a-loft', user_id: targetId })
      .update({ scope_id: 'a-studio' })
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: ownerId })
      .update({ role: 'viewer' })
    const nonAdmin = await startView(client, cookie, targetId)
    nonAdmin.assertStatus(403)
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: ownerId })
      .update({ role: 'owner' })
    await db.from('account_sessions').where('user_id', ownerId).delete()
    const revoked = await asSession(
      client
        .visit('api.masquerade.store', { companyId: 'a-studio' })
        .header('sec-fetch-site', 'same-origin'),
      cookie
    )
      .json({ targetUserId: targetId })
      .send()
    revoked.assertStatus(401)
  })

  test('ends an open view as soon as the viewer loses the role that permits it', async ({
    client,
    assert,
  }) => {
    const { cookie, ownerId, targetId, owner } = await fixture(client, 'editor')
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: ownerId })
      .update({ role: 'viewer' })
    const read = await asUser(
      client.visit('api.company_state.show').qs({ companyId: 'a-studio' }),
      owner
    ).send()
    read.assertStatus(409)
    const status = await asUser(client.visit('api.masquerade.show'), owner).send()
    status.assertStatus(200)
    const current = status.body()!.data as { active: boolean; masqueradeToken: string }
    assert.isFalse(current.active)
    const ended = await asUser(
      client.visit('api.masquerade.destroy').header('sec-fetch-site', 'same-origin'),
      owner,
      current.masqueradeToken
    )
      .json({ token: current.masqueradeToken, reason: 'explicit' })
      .send()
    ended.assertStatus(200)
  })

  test('allows a valid Owner session older than the fresh-action window to start viewing', async ({
    client,
    assert,
  }) => {
    const { cookie, ownerId, targetId } = await fixture(client)
    await db
      .from('account_sessions')
      .where('user_id', ownerId)
      .update({ created_at: new Date(Date.now() - 16 * 60_000).toISOString() })
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    assert.equal((started.body().data as { targetUserId: string }).targetUserId, targetId)
  })

  test('the scheduled prune deletes events older than the configured retention', async ({
    client,
    db: dbAssert,
  }) => {
    const { cookie, ownerId, targetId } = await fixture(client)
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    await db
      .from('masquerade_events')
      .where({ actor_id: ownerId, kind: 'started' })
      .update({ at: new Date(Date.now() - 366 * 24 * 60 * 60_000).toISOString() })

    await storageMaintenance.pruneExpiredMasquerades()

    await dbAssert.assertMissing('masquerade_events', { actor_id: ownerId, kind: 'started' })
  })

  test('ends the view when the target changes credentials', async ({ client, assert }) => {
    const { cookie, targetId, owner } = await fixture(client)
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    await db
      .from('users')
      .where('id', targetId)
      .update({ credentials_changed_at: new Date().toISOString() })
    const status = await asUser(client.visit('api.masquerade.show'), owner).send()
    status.assertStatus(200)
    assert.isFalse((status.body()!.data as { active: boolean }).active)
  })

  test('reports inactive for anonymous and revoked sessions without restoring data access', async ({
    client,
    assert,
  }) => {
    const anonymous = await client.visit('api.masquerade.show').send()
    anonymous.assertStatus(200)
    assert.deepEqual(anonymous.body()!.data, { active: false, masqueradeToken: null })
    const { cookie, targetId } = await fixture(client)
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    await db.from('account_sessions').delete()
    const revoked = await asSession(client.visit('api.masquerade.show'), cookie).send()
    revoked.assertStatus(200)
    assert.deepEqual(revoked.body()!.data, { active: false, masqueradeToken: null })
    const deniedRead = await asSession(
      client.visit('api.company_state.show').qs({ companyId: 'a-studio' }),
      cookie
    ).send()
    deniedRead.assertStatus(401)
    const anonymousStart = await client
      .visit('api.masquerade.store', { companyId: 'a-studio' })
      .header('sec-fetch-site', 'same-origin')
      .json({ targetUserId: targetId })
      .send()
    anonymousStart.assertStatus(401)
    assert.deepEqual(anonymousStart.body(), {
      errors: [{ code: 'E_SIGN_IN_REQUIRED', message: 'Sign-in required.' }],
    })
  })

  test('view-as controls answer package refusals with the shared error codes', async ({
    client,
    assert,
  }) => {
    const { cookie, targetId, owner } = await fixture(client)
    const { id: outsiderId } = await verifiedIdentity(
      'diana.prince@themyscira.example',
      'Diana Prince'
    )
    const outsider = await startView(client, cookie, outsiderId)
    outsider.assertStatus(403)
    assert.deepEqual(outsider.body(), {
      errors: [{ code: 'E_MASQUERADE_NOT_ALLOWED', message: 'Masquerade is not allowed' }],
    })

    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    const again = await startView(client, cookie, targetId)
    again.assertStatus(409)
    assert.deepEqual(again.body(), {
      errors: [{ code: 'E_MASQUERADE_ALREADY_ACTIVE', message: 'Masquerade is already active' }],
    })
    const activeToken = await masqueradeToken(client, cookie)
    const ended = await asUser(
      client.visit('api.masquerade.destroy').header('sec-fetch-site', 'same-origin'),
      owner,
      activeToken
    )
      .json({ token: activeToken, reason: 'explicit' })
      .send()
    ended.assertStatus(200)

    const masqueradeModes = await app.container.make(MasqueradeModeService)
    const service = await masqueradeModes.getMasqueradeService()
    const originalStart = service.start
    try {
      for (const [code, status, body] of [
        [
          'E_MASQUERADE_UNAUTHENTICATED',
          401,
          {
            errors: [
              { code: 'E_MASQUERADE_UNAUTHENTICATED', message: 'Actor authentication required' },
            ],
          },
        ],
        [
          'E_MASQUERADE_UNAVAILABLE',
          503,
          { errors: [{ code: 'E_MASQUERADE_UNAVAILABLE', message: 'Masquerade is unavailable' }] },
        ],
      ] as const) {
        service.start = async () => {
          throw new masqueradeErrors[code]()
        }
        const refused = await startView(client, cookie, targetId)
        refused.assertStatus(status)
        assert.deepEqual(refused.body(), body)
      }
    } finally {
      service.start = originalStart
    }
  })

  test('refuses an Admin a view as the Owner and creates no mode', async ({ client, assert }) => {
    const { cookie, companyOwnerId, owner } = await adminFixture(client)
    const refused = await startView(client, cookie, companyOwnerId)
    refused.assertStatus(403)
    const status = await asUser(
      client.visit('api.masquerade.show').qs({ companyId: 'a-studio' }),
      owner
    ).send()
    status.assertStatus(200)
    assert.isFalse(((status.body() as { data: unknown }).data as { active: boolean }).active)
  })

  test('lets an Admin view as an Admin, Editor or Viewer', async ({ client, assert }) => {
    const { cookie, targetId, owner } = await adminFixture(client, 'admin')
    for (const role of ['admin', 'editor', 'viewer'] as const) {
      await db
        .from('memberships')
        .where({ scope_id: 'a-studio', user_id: targetId })
        .update({ role })
      const started = await startView(client, cookie, targetId)
      started.assertStatus(200)
      assert.equal((started.body().data as { effectiveRole: string }).effectiveRole, role)
      const read = await asUser(
        client.visit('api.planning.show', { companyId: 'a-studio' }),
        owner
      ).send()
      read.assertStatus(200)
      await endView(client, cookie)
    }
  })

  test("ends an Admin's view when the target is promoted to Owner", async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie, adminId, companyOwnerId, targetId, owner } = await adminFixture(client)
    await insertPrivateClient()
    // The first refused read ends the mode, so each read gets its own view.
    for (const [index, [path, request]] of (
      [
        ['planning', () => client.visit('api.planning.show', { companyId: 'a-studio' })],
        ['state', () => client.visit('api.company_state.show').qs({ companyId: 'a-studio' })],
        ['export', () => client.visit('api.company_export.show', { companyId: 'a-studio' })],
      ] as const
    ).entries()) {
      await db
        .from('memberships')
        .where({ scope_id: 'a-studio', user_id: companyOwnerId })
        .update({ role: 'owner' })
      await db
        .from('memberships')
        .where({ scope_id: 'a-studio', user_id: targetId })
        .update({ role: 'editor' })
      const started = await startView(client, cookie, targetId)
      started.assertStatus(200)
      await promoteToOwner(targetId, companyOwnerId)
      const read = await asUser(request(), owner).send()
      await dbAssert.assertHas(
        'masquerade_events',
        { actor_id: adminId, kind: 'invalidated', outcome_code: 'policy_denied' },
        index + 1
      )
      read.assertStatus(409)
      assert.notInclude(read.text(), privateClientName, path)
      const status = await asUser(
        client.visit('api.masquerade.show').qs({ companyId: 'a-studio' }),
        owner
      ).send()
      status.assertStatus(200)
      const current = (status.body() as { data: unknown }).data as {
        active: boolean
        effectiveRole?: string
      }
      assert.isFalse(current.active, path)
      assert.notEqual(current.effectiveRole, 'owner', path)
    }
  })

  test('refuses a planning read admitted before the target was promoted above the Admin', async ({
    client,
    assert,
  }) => {
    const { cookie, companyOwnerId, targetId, owner } = await adminFixture(client)
    await insertPrivateClient()
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    const service = await masqueradeAdmission()
    const serviceWithTestGate = service as unknown as {
      resolve(request: HttpContext): Promise<ResolvedContext>
    }
    const originalResolve = service.resolve.bind(service)
    const gate = requestBarrier()
    serviceWithTestGate.resolve = async (request) => {
      const resolved = await originalResolve(request)
      if (request.request.header('x-test-admission-pause') === 'promote') {
        await gate.pause()
      }
      return resolved
    }
    try {
      const pendingRead = asUser(
        client
          .visit('api.planning.show', { companyId: 'a-studio' })
          .header('x-test-admission-pause', 'promote'),
        owner
      ).send()
      await gate.entered()
      await promoteToOwner(targetId, companyOwnerId)
      gate.release()
      const read = await pendingRead
      read.assertStatus(403)
      assert.equal(firstError(read).code, 'E_ACCOUNT_MEMBERSHIP_LOST')
      assert.notInclude(read.text(), privateClientName)
    } finally {
      gate.release()
      serviceWithTestGate.resolve = originalResolve
    }
  })

  test('refuses a state read in the company where the target outranks the Admin', async ({
    client,
    assert,
  }) => {
    const { cookie, adminId, companyOwnerId, targetId, owner } = await adminFixture(client)
    await insertPrivateClient()
    await createFixtureCompanyForOwner(adminId, 'Stark Industries', 'a-tower')
    await MembershipFactory.merge({ scopeId: 'a-tower', userId: targetId, role: 'editor' }).create()
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    await promoteToOwner(targetId, companyOwnerId)
    // The query names no route company, so admission accepts the view through a-tower and only
    // the in-transaction check sees that the target outranks the Admin in a-studio.
    const read = await asUser(
      client.visit('api.company_state.show').qs({ companyId: 'a-studio' }),
      owner
    ).send()
    read.assertStatus(403)
    // Only a planning read answers E_ACCOUNT_MEMBERSHIP_LOST; the state read keeps its own code.
    assert.equal(firstError(read).code, 'E_IDENTITY_AUTHORIZATION_DENIED')
    assert.notInclude(read.text(), privateClientName)
  })

  test("reports an Admin's view only where the target does not outrank them", async ({
    client,
    assert,
  }) => {
    const { cookie, adminId, companyOwnerId, targetId, owner } = await adminFixture(client)
    await createFixtureCompanyForOwner(adminId, 'Stark Industries', 'a-tower')
    await MembershipFactory.merge({ scopeId: 'a-tower', userId: targetId, role: 'editor' }).create()
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)
    await promoteToOwner(targetId, companyOwnerId)
    // a-studio sorts first, so the status search reaches it before a-tower.
    for (const [path, request] of [
      ['with a company', () => client.visit('api.masquerade.show').qs({ companyId: 'a-studio' })],
      ['without a company', () => client.visit('api.masquerade.show')],
    ] as const) {
      const status = await asUser(request(), owner).send()
      status.assertStatus(200)
      assert.deepInclude(
        (status.body() as { data: unknown }).data,
        { active: true, companyId: 'a-tower', effectiveRole: 'editor' },
        path
      )
    }
  })

  test('refuses starting a view for an Admin whose email is unconfirmed', async ({ client }) => {
    const ownerId = await createIdentity('bruce.wayne@wayne.example', { name: 'Bruce Wayne' })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', 'a-studio')
    const targetId = await createIdentity('dick.grayson@wayne.example', { name: 'Dick Grayson' })
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: targetId,
      role: 'editor',
    }).create()
    const adminId = await createIdentity('barbara.gordon@wayne.example', { verified: false })
    await MembershipFactory.merge({ scopeId: 'a-studio', userId: adminId, role: 'admin' }).create()
    const admin = await User.findOrFail(adminId)

    const started = await client
      .visit('api.masquerade.store', { companyId: 'a-studio' })
      .header('sec-fetch-site', 'same-origin')
      .loginAs(admin)
      .json({ targetUserId: targetId })
      .send()
    started.assertStatus(403)
  })

  test('ends an active view and surfaces the admission gate when admission is revoked mid-session', async ({
    client,
    assert,
  }) => {
    const { cookie, adminId, targetId } = await adminFixture(client)
    const admin = await User.findOrFail(adminId)
    const started = await startView(client, cookie, targetId)
    started.assertStatus(200)

    await admission.operator.revoke({ email: admin.email })

    const status = await asSession(client.visit('api.masquerade.show'), cookie).send()
    status.assertStatus(200)
    assert.deepInclude(status.body().data as Record<string, unknown>, { active: false })

    const bootstrap = await asSession(client.visit('api.bootstrap.show'), cookie).send()
    bootstrap.assertStatus(200)
    const body = bootstrap.body().data as {
      masquerade: { active: boolean }
      session: { authenticated: boolean; admission: { admitted: boolean } } | null
    }
    assert.isFalse(body.masquerade.active)
    assert.isNotNull(body.session)
    assert.isFalse(body.session?.admission.admitted)
  })
})
