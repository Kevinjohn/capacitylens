import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import db from '@adonisjs/lucid/services/db'
import { resetState, readState } from '#tests/helpers/state_fixture'
import { seed } from '@capacitylens/shared/data/seed'
import { expectStatus, signInThroughRoute, createIdentity } from '#tests/helpers/identities'
import { signedInAs, withSessionCookie } from '#tests/helpers/authenticated_data_fixture'
import { randomUUID } from 'node:crypto'
import type { ApiClient } from '@japa/api-client'
import env from '#start/env'
import { buildCompanyExport } from '@capacitylens/shared/data/companyExport'
import User from '#models/user'
import { firstError } from '#tests/helpers/http_errors'

test.group('native authorization and role projections', (group) => {
  const companyId = 'a-studio'
  const otherCompanyId = 'a-loft'
  const password = 'batman-secret-2026'
  const privateClientName = 'SENTINEL_PRIVATE_CLIENT_NAME'
  const privateProjectName = 'SENTINEL_PRIVATE_PROJECT_NAME'
  const privateTimeOffNote = 'SENTINEL_PRIVATE_TIME_OFF_NOTE'
  const roles = ['viewer', 'editor', 'admin', 'owner'] as const
  const input = (baseRevision: number, intent: Record<string, unknown>) => ({
    mutationId: randomUUID(),
    baseRevision,
    intent,
  })
  type Role = (typeof roles)[number]

  function trusted<T extends { header(name: string, value: string): T }>(request: T) {
    return request.header('sec-fetch-site', 'same-origin')
  }

  function configureAuth(cleanup: (callback: () => void) => void) {
    const prior = {
      openSignUp: env.get('CAPACITYLENS_ALLOW_OPEN_SIGN_UP'),
      rateLimit: env.get('CAPACITYLENS_RATE_LIMIT'),
    }
    env.set('CAPACITYLENS_ALLOW_OPEN_SIGN_UP', false)
    env.set('CAPACITYLENS_RATE_LIMIT', 0)
    cleanup(() => {
      env.set('CAPACITYLENS_ALLOW_OPEN_SIGN_UP', prior.openSignUp)
      env.set('CAPACITYLENS_RATE_LIMIT', prior.rateLimit)
    })
  }

  async function createMember(role: Role) {
    const email = `wayne-${randomUUID()}@example.test`
    const userId = await createIdentity(email, { password, name: 'Bruce Wayne' })
    await MembershipFactory.merge({ scopeId: companyId, userId, role }).create()
    return { user: await User.findOrFail(userId), userId }
  }

  async function setRole(userId: string, role: Role) {
    await db.from('memberships').where({ scope_id: companyId, user_id: userId }).update({ role })
  }

  async function stateFor(client: ApiClient, actor: User, targetCompanyId = companyId) {
    return signedInAs(
      trusted(client.visit('api.company_state.show').qs({ companyId: targetCompanyId })),
      actor
    ).send()
  }

  async function currentUser(client: ApiClient, actor: User) {
    return signedInAs(trusted(client.visit('api.session.show')), actor).send()
  }

  async function writeDismissal(
    client: ApiClient,
    actor: User,
    body: Record<string, unknown> = { dismissed: true }
  ) {
    return signedInAs(trusted(client.visit('api.getting_started.update', { companyId })), actor)
      .json(body as never)
      .send()
  }

  /** An import of the seeded company's own full export. */
  async function seedImport() {
    const document = buildCompanyExport(await readState(companyId, true), {
      companyId,
      completeness: 'full',
    })
    return { companyId, document, baseRevision: 0 }
  }

  async function importSeed(client: ApiClient, actor: User) {
    return signedInAs(trusted(client.visit('api.imports.store')), actor)
      .json(await seedImport())
      .send()
  }

  async function anonymiseResource(client: ApiClient, actor: User, id: string) {
    return signedInAs(
      trusted(client.visit('api.resource_anonymisations.store', { companyId, id })),
      actor
    )
      .json({})
      .send()
  }

  async function preparePrivateProjection() {
    const fixture = seed()
    const client = fixture.clients.find(
      (row) => row.companyId === companyId && row.builtin !== true
    )
    const project = fixture.projects.find((row) => row.companyId === companyId)
    const resource = fixture.resources.find((row) => row.companyId === companyId)
    const timeOff = fixture.timeOff.find((row) => row.companyId === companyId)
    if (!client || !project || !resource || !timeOff)
      throw new Error('Seed data is missing the authorization projection fixture')
    await db
      .from('clients')
      .where({ id: client.id })
      .update({ name: privateClientName, is_private: true, code_name: 'Nightwing' })
    await db
      .from('projects')
      .where({ id: project.id })
      .update({ name: privateProjectName, is_private: true, code_name: 'Aurora' })
    await db.from('time_off').where({ id: timeOff.id }).update({ note: privateTimeOffNote })
    return {
      clientId: client.id,
      projectId: project.id,
      resourceId: resource.id,
      timeOffId: timeOff.id,
    }
  }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await db.from('account_admissions').delete()
    await db.from('account_invitations').delete()
    await db.from('adonis_sessions').delete()
    await db.from('memberships').delete()
    await db.from('users').delete()
    await db.from('rate_limits').delete()
    await db.from('company_getting_started_dismissals').delete()
    await resetState(true)
  })

  test('protected reads require a real member and cross-company rows stay concealed', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { user, userId } = await createMember('editor')

    const anonymous = await trusted(client.visit('api.company_state.show').qs({ companyId })).send()
    anonymous.assertStatus(401)
    const openHealth = await client.visit('health_checks.live').send()
    openHealth.assertStatus(200)

    await db.from('memberships').where({ user_id: userId }).delete()
    const nonMember = await stateFor(client, user)
    nonMember.assertStatus(403)
    const nonMemberProjection = await currentUser(client, user)
    nonMemberProjection.assertStatus(200)

    await MembershipFactory.merge({ scopeId: companyId, userId, role: 'editor' }).create()
    const foreignRead = await stateFor(client, user, otherCompanyId)
    foreignRead.assertStatus(403)

    const foreignClient = seed().clients.find((row) => row.companyId === otherCompanyId)
    assert.isDefined(foreignClient)
    const concealed = await signedInAs(
      trusted(client.post(`/api/v1/clients/${foreignClient!.id}/archive`)),
      user
    )
      .json({ companyId })
      .send()
    concealed.assertStatus(404)
    assert.notInclude(JSON.stringify(concealed.body()), foreignClient!.name)
    const foreignRow = await db.from('clients').where({ id: foreignClient!.id }).first()
    assert.equal(foreignRow?.company_id, otherCompanyId)
  })

  test('four roles separate read, ordinary write, resource anonymisation, and whole-slice import access', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { user, userId } = await createMember('viewer')
    const anonymiseCandidates = seed().resources.filter((row) => row.companyId === companyId)
    assert.isAtLeast(anonymiseCandidates.length, 2)

    for (const role of roles) {
      await setRole(userId, role)
      const read = await stateFor(client, user)
      read.assertStatus(200)
      const body = read.body().data as {
        companies: Array<{ id: string }>
        clients: Array<{ companyId: string }>
      }
      assert.deepEqual(
        body.companies.map((row) => row.id),
        [companyId]
      )
      assert.isTrue(body.clients.every((row) => row.companyId === companyId))

      const me = await currentUser(client, user)
      me.assertStatus(200)

      const currentPlanning = await signedInAs(
        trusted(client.visit('api.planning.show', { companyId })),
        user
      ).send()
      currentPlanning.assertStatus(200)
      const planning = currentPlanning.body().data as { revision: number }
      const settingsRequest = trusted(client.visit('api.planning_mutations.store', { companyId }))
      const setting = await signedInAs(settingsRequest, user)
        .json(
          input(planning.revision, {
            operation: 'settings.update',
            changes: { name: `Gotham planning ${role}` },
          }) as never
        )
        .send()
      assert.equal(setting.status(), role === 'viewer' ? 403 : 200, `${role} ordinary write`)

      const dismissal = await writeDismissal(client, user)
      assert.equal(
        dismissal.status(),
        role === 'admin' || role === 'owner' ? 200 : 403,
        `${role} checklist dismissal`
      )
      const dismissalCount = await db
        .from('company_getting_started_dismissals')
        .where('company_id', companyId)
        .count('* as total')
      assert.equal(dismissalCount[0]?.total, role === 'admin' || role === 'owner' ? 1 : 0)
      if (role === 'admin' || role === 'owner') {
        await db.from('company_getting_started_dismissals').delete()
      }

      const target = role === 'owner' ? anonymiseCandidates[1]! : anonymiseCandidates[0]!
      const anonymised = await anonymiseResource(client, user, target.id)
      assert.equal(
        anonymised.status(),
        role === 'admin' || role === 'owner' ? 204 : 403,
        `${role} resource anonymisation`
      )

      const importing = await importSeed(client, user)
      assert.equal(importing.status(), 403, `${role} import without password confirmation`)
    }
  })

  test('state projection scopes resources and redacts private names and time-off notes by role', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { user, userId } = await createMember('owner')
    const fixture = await preparePrivateProjection()

    for (const role of roles) {
      await setRole(userId, role)
      const response = await stateFor(client, user)
      response.assertStatus(200)
      const serialized = JSON.stringify(response.body().data)
      const body = response.body().data as {
        clients: Array<{ id: string; name: string; codeName?: string | null }>
        projects: Array<{ id: string; name: string; codeName?: string | null }>
        resources: Array<{ id: string; companyId: string }>
        timeOff: Array<{ id: string; note?: string | null }>
      }
      const projectedClient = body.clients.find((row) => row.id === fixture.clientId)
      const projectedProject = body.projects.find((row) => row.id === fixture.projectId)
      const projectedTimeOff = body.timeOff.find((row) => row.id === fixture.timeOffId)
      assert.isDefined(projectedClient, `${role} client projection`)
      assert.isDefined(projectedProject, `${role} project projection`)
      assert.isDefined(projectedTimeOff, `${role} time-off projection`)
      assert.isTrue(body.resources.every((row) => row.companyId === companyId))
      assert.include(
        body.resources.map((row) => row.id),
        fixture.resourceId
      )

      if (role === 'owner') {
        assert.equal(projectedClient!.name, privateClientName)
        assert.equal(projectedProject!.name, privateProjectName)
        assert.equal(projectedClient!.codeName, 'Nightwing')
        assert.equal(projectedProject!.codeName, 'Aurora')
        assert.equal(projectedTimeOff!.note, privateTimeOffNote)
      } else {
        assert.equal(projectedClient!.name, '"Nightwing"')
        assert.equal(projectedProject!.name, '"Aurora"')
        assert.isNull(projectedClient!.codeName)
        assert.isNull(projectedProject!.codeName)
        assert.notInclude(serialized, privateClientName)
        assert.notInclude(serialized, privateProjectName)
        if (role === 'admin') assert.equal(projectedTimeOff!.note, privateTimeOffNote)
        else {
          assert.isNull(projectedTimeOff!.note)
          assert.notInclude(serialized, privateTimeOffNote)
        }
      }
    }
  })

  test('import needs a password confirmation however recent the sign-in, while reads and writes do not', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { user, userId } = await createMember('owner')
    // A fresh sign-in per request would never be 16 minutes old, so reuse one session.
    const { cookie } = await signInThroughRoute(client, user.email, password)
    const stateOnSession = () =>
      withSessionCookie(
        trusted(client.visit('api.company_state.show').qs({ companyId })),
        cookie
      ).send()
    const dismissOnSession = () =>
      withSessionCookie(trusted(client.visit('api.getting_started.update', { companyId })), cookie)
        .json({ dismissed: true })
        .send()
    for (const ageMinutes of [0, 16]) {
      await db
        .from('account_sessions')
        .where('user_id', userId)
        .update({ created_at: new Date(Date.now() - ageMinutes * 60_000).toISOString() })
      const imported = await withSessionCookie(trusted(client.visit('api.imports.store')), cookie)
        .json(await seedImport())
        .send()
      imported.assertStatus(403)
      assert.equal(firstError(imported).code, 'E_PASSWORD_CONFIRMATION_REQUIRED')
      await expectStatus(stateOnSession(), 200)
      await expectStatus(dismissOnSession(), 200)
    }
  })

  test('a current role downgrade takes effect on the next data transaction', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { user, userId } = await createMember('admin')
    // One session throughout: the downgrade must reach a sign-in that already exists.
    const { cookie } = await signInThroughRoute(client, user.email, password)
    const stateOnSession = () =>
      withSessionCookie(
        trusted(client.visit('api.company_state.show').qs({ companyId })),
        cookie
      ).send()
    const dismissOnSession = () =>
      withSessionCookie(trusted(client.visit('api.getting_started.update', { companyId })), cookie)
        .json({ dismissed: true })
        .send()
    const before = await dismissOnSession()
    before.assertStatus(200)

    await setRole(userId, 'viewer')
    const denied = await dismissOnSession()
    denied.assertStatus(403)
    const stillReadable = await stateOnSession()
    stillReadable.assertStatus(200)
    assert.deepEqual(
      await db
        .from('company_getting_started_dismissals')
        .where('company_id', companyId)
        .count('* as total'),
      [{ total: 1 }]
    )
  })

  test('an invalid getting-started dismissal is refused and records nothing', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { user } = await createMember('owner')
    for (const body of [{}, { dismissed: false }, { dismissed: 'yes' }]) {
      const refused = await writeDismissal(client, user, body)
      refused.assertStatus(422)
      assert.isNotEmpty((refused.body() as { errors?: unknown[] }).errors, JSON.stringify(body))
    }
    assert.deepEqual(
      await db
        .from('company_getting_started_dismissals')
        .where('company_id', companyId)
        .count('* as total'),
      [{ total: 0 }]
    )
  })
})
