import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import database from '@adonisjs/lucid/services/db'
import type { ApiClient, ApiRequest } from '@japa/api-client'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'
import {
  createFixtureCompanyForOwner,
  signedInAs,
  withSessionCookie,
} from '#tests/helpers/authenticated_data_fixture'
import {
  clearIdentities,
  createUser,
  fixturePassword,
  signInThroughRoute,
} from '#tests/helpers/identities'
import { firstError } from '#tests/helpers/http_errors'
import { readPlanningRevision } from '#tests/helpers/data/planning_revision'
import { openPlanningStream } from '#tests/helpers/planning/event_stream'
import { requestBarrier } from '#tests/helpers/request_barrier'
import type User from '#models/user'
import { AuditService } from '#services/audit_service'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import { PlanningRevisionService } from '#services/planning_revision_service'

const revocation = {
  scope_id: 'a-studio',
  action: 'member.sessions.revoke',
  subject_type: 'member',
}

test.group('member session revocation', (group) => {
  type Role = 'owner' | 'admin' | 'editor' | 'viewer'

  /** Wayne Enterprises with one member of each role, a second Admin and a member of another company. */
  async function company() {
    const people = {
      owner: await createUser({
        email: 'bruce.wayne@wayne.example',
        password: fixturePassword,
        name: 'Bruce Wayne',
      }),
      admin: await createUser({
        email: 'diana.prince@wayne.example',
        password: fixturePassword,
        name: 'Diana Prince',
      }),
      secondAdmin: await createUser({
        email: 'hal.jordan@wayne.example',
        password: fixturePassword,
        name: 'Hal Jordan',
      }),
      editor: await createUser({
        email: 'clark.kent@wayne.example',
        password: fixturePassword,
        name: 'Clark Kent',
      }),
      viewer: await createUser({
        email: 'barry.allen@wayne.example',
        password: fixturePassword,
        name: 'Barry Allen',
      }),
      outsider: await createUser({
        email: 'tony.stark@stark.example',
        password: fixturePassword,
        name: 'Tony Stark',
      }),
    }
    await createFixtureCompanyForOwner(people.owner.id, 'Wayne Enterprises', 'a-studio')
    await createFixtureCompanyForOwner(people.outsider.id, 'Stark Industries', 'b-studio')
    const roles: [User, Role][] = [
      [people.admin, 'admin'],
      [people.secondAdmin, 'admin'],
      [people.editor, 'editor'],
      [people.viewer, 'viewer'],
    ]
    for (const [user, role] of roles) {
      await MembershipFactory.merge({ scopeId: 'a-studio', userId: user.id, role }).create()
    }
    return people
  }

  function revoke(client: ApiClient, actor: User, userId: string, companyId = 'a-studio') {
    return signedInAs(client.visit('api.member_sessions.destroy', { companyId, userId }), actor)
  }

  /** Reads the session the cookie names without any write context, as the next page load would. */
  function asCookie<T extends ApiRequest>(request: T, cookie: string): T {
    return request.withCookie('adonis-session', cookie).header('sec-fetch-site', 'same-origin') as T
  }

  /** Asserts the status of the session read the cookie's sign-in answers. */
  async function assertSession(client: ApiClient, cookie: string, status: number) {
    const response = await asCookie(client.visit('api.session.show'), cookie).send()
    response.assertStatus(status)
  }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
  })
  group.each.teardown(async () => {
    const planningEvents = await app.container.make(PlanningEventsService)
    planningEvents.closeAll()
  })

  test('an Owner or Admin ends the sessions of a member they manage, and no one else may', async ({
    client,
    assert,
    db,
  }) => {
    const people = await company()
    const cases: [caller: keyof typeof people, target: keyof typeof people, status: number][] = [
      ['owner', 'admin', 200],
      ['owner', 'editor', 200],
      ['owner', 'viewer', 200],
      ['admin', 'secondAdmin', 200],
      ['admin', 'editor', 200],
      ['admin', 'viewer', 200],
      ['admin', 'owner', 403],
      ['owner', 'owner', 403],
      ['admin', 'admin', 403],
      ['editor', 'viewer', 403],
      ['editor', 'editor', 403],
      ['viewer', 'editor', 403],
      ['viewer', 'viewer', 403],
      ['owner', 'outsider', 404],
    ]
    for (const [caller, target, status] of cases) {
      const response = await revoke(client, people[caller], people[target].id).send()
      assert.equal(response.status(), status, `${caller} → ${target}`)
      if (status === 200) {
        assert.deepInclude(response.body().data, { userId: people[target].id }, caller)
      }
    }
    for (const [caller, target, status] of cases) {
      const entry = { ...revocation, actor_id: people[caller].id, subject_id: people[target].id }
      if (status === 200) await db.assertHas('audit_events', entry, 1)
      else await db.assertMissing('audit_events', entry)
    }
    // A member of another company is unknown here, and that company's Owner keeps their sessions.
    const foreign = await revoke(client, people.owner, people.outsider.id, 'b-studio').send()
    foreign.assertStatus(403)
  })

  test("the target's next request is refused 401 while the caller stays signed in", async ({
    client,
    assert,
    db,
  }) => {
    const people = await company()
    const first = await signInThroughRoute(client, 'clark.kent@wayne.example')
    const second = await signInThroughRoute(client, 'clark.kent@wayne.example')
    const caller = await signInThroughRoute(client, 'diana.prince@wayne.example')
    for (const { cookie } of [first, second]) {
      await assertSession(client, cookie, 200)
    }

    const revoked = await withSessionCookie(
      client.visit('api.member_sessions.destroy', {
        companyId: 'a-studio',
        userId: people.editor.id,
      }),
      caller.cookie
    ).send()
    revoked.assertStatus(200)
    assert.deepEqual(revoked.body().data, { userId: people.editor.id, revokedCount: 2 })

    for (const { cookie } of [first, second]) {
      await assertSession(client, cookie, 401)
      const planning = await asCookie(
        client.visit('api.planning.show', { companyId: 'a-studio' }),
        cookie
      ).send()
      planning.assertStatus(401)
    }
    await assertSession(client, caller.cookie, 200)
    await db.assertHas(
      'audit_events',
      { ...revocation, actor_id: people.admin.id, subject_id: people.editor.id },
      1
    )
    // The member did not change their own credentials, so no entry says they did.
    await db.assertMissing('audit_events', {
      action: 'identity.credentials_changed',
      subject_id: people.editor.id,
    })
    // The target signs in again with their password.
    await signInThroughRoute(client, 'clark.kent@wayne.example')
  })

  test('a repeated request replays its result once, and a reused key for another member conflicts', async ({
    client,
    assert,
    db,
  }) => {
    const people = await company()
    const identity = {
      'x-account-operation-id': 'member-sessions-command-0001',
      'idempotency-key': 'member-sessions-idempotency-0001',
    }
    await signInThroughRoute(client, 'clark.kent@wayne.example')
    const revoked = await revoke(client, people.owner, people.editor.id).headers(identity).send()
    revoked.assertStatus(200)
    assert.deepEqual(revoked.body().data, { userId: people.editor.id, revokedCount: 1 })

    // A sign-in after the first request is not ended by its replay.
    const later = await signInThroughRoute(client, 'clark.kent@wayne.example')
    const replay = await revoke(client, people.owner, people.editor.id).headers(identity).send()
    replay.assertStatus(200)
    assert.deepEqual(replay.body().data, revoked.body().data)
    await assertSession(client, later.cookie, 200)
    await db.assertHas('audit_events', { ...revocation, subject_id: people.editor.id }, 1)

    const reused = await revoke(client, people.owner, people.viewer.id).headers(identity).send()
    reused.assertStatus(409)
    assert.equal(firstError(reused).code, 'E_IDEMPOTENCY_CONFLICT')
    await db.assertMissing('audit_events', { ...revocation, subject_id: people.viewer.id })
  })

  test('view-as mode refuses the revocation and leaves the sessions', async ({
    client,
    assert,
    db,
  }) => {
    const people = await company()
    const target = await signInThroughRoute(client, 'clark.kent@wayne.example')
    const owner = await signInThroughRoute(client, 'bruce.wayne@wayne.example')
    const started = await withSessionCookie(
      client.visit('api.masquerade.store', { companyId: 'a-studio' }),
      owner.cookie
    )
      .json({ targetUserId: people.admin.id })
      .send()
    started.assertStatus(200)

    const refused = await withSessionCookie(
      client.visit('api.member_sessions.destroy', {
        companyId: 'a-studio',
        userId: people.editor.id,
      }),
      owner.cookie
    ).send()
    refused.assertStatus(403)
    assert.equal(firstError(refused).code, 'E_MASQUERADE_ACTION_BLOCKED')
    await assertSession(client, target.cookie, 200)
    await db.assertMissing('audit_events', { ...revocation, subject_id: people.editor.id })
  })

  test('the route refuses a body and malformed identifiers without side effects', async ({
    client,
    db,
  }) => {
    const people = await company()
    const withBody = await revoke(client, people.owner, people.editor.id)
      .json({ userId: people.viewer.id } as never)
      .send()
    withBody.assertStatus(422)
    const malformed = await revoke(client, people.owner, 'bad.id').send()
    malformed.assertStatus(422)
    await db.assertMissing('audit_events', { action: 'member.sessions.revoke' })
  })
  test('suspending a member ends their sessions with the change; restoring one keeps sessions', async ({
    client,
    db,
  }) => {
    const people = await company()
    const target = { companyId: 'a-studio', userId: people.editor.id }
    const first = await signInThroughRoute(client, 'clark.kent@wayne.example')
    const second = await signInThroughRoute(client, 'clark.kent@wayne.example')
    const caller = await signInThroughRoute(client, 'diana.prince@wayne.example')

    const suspended = await withSessionCookie(
      client.visit('api.member_status.update', target),
      caller.cookie
    )
      .json({ status: 'suspended' })
      .send()
    suspended.assertStatus(200)
    for (const { cookie } of [first, second]) {
      await assertSession(client, cookie, 401)
    }
    await assertSession(client, caller.cookie, 200)
    await db.assertHas(
      'audit_events',
      { scope_id: 'a-studio', action: 'member.status_changed', subject_id: people.editor.id },
      1
    )

    // A suspended identity can still sign in; restoring its membership leaves that sign-in alone.
    const whileSuspended = await signInThroughRoute(client, 'clark.kent@wayne.example')
    const restored = await withSessionCookie(
      client.visit('api.member_status.update', target),
      caller.cookie
    )
      .json({ status: 'active' })
      .send()
    restored.assertStatus(200)
    await assertSession(client, whileSuspended.cookie, 200)
    const planning = await asCookie(
      client.visit('api.planning.show', { companyId: 'a-studio' }),
      whileSuspended.cookie
    ).send()
    planning.assertStatus(200)
  })
  /** Both commands that end a member's sign-ins, sent to `a-studio` with a real session. */
  const commands = [
    {
      name: 'sign out everywhere',
      action: 'member.sessions.revoke',
      suspends: false,
      send: (client: ApiClient, cookie: string, userId: string, headers = {}) =>
        withSessionCookie(
          client.visit('api.member_sessions.destroy', { companyId: 'a-studio', userId }),
          cookie
        )
          .headers(headers)
          .send(),
    },
    {
      name: 'suspend',
      action: 'member.status_changed',
      suspends: true,
      send: (client: ApiClient, cookie: string, userId: string, headers = {}) =>
        withSessionCookie(
          client.visit('api.member_status.update', { companyId: 'a-studio', userId }),
          cookie
        )
          .headers(headers)
          .json({ status: 'suspended' })
          .send(),
    },
  ]

  /**
   * Gives the Admin and the Editor of `a-studio` these roles in `b-studio`. A target who owns
   * `b-studio` replaces its Owner.
   */
  async function joinSecondCompany(
    people: Awaited<ReturnType<typeof company>>,
    roles: { admin?: Role; editor: Role }
  ) {
    if (roles.editor === 'owner')
      await database.from('memberships').where('scope_id', 'b-studio').delete()
    for (const person of ['admin', 'editor'] as const) {
      const role = roles[person]
      if (!role) continue
      await MembershipFactory.merge({
        scopeId: 'b-studio',
        userId: people[person].id,
        role,
      }).create()
    }
  }

  function readMemberships(userId: string) {
    return database
      .from('memberships')
      .where('user_id', userId)
      .orderBy('scope_id')
      .select('scope_id', 'role', 'status')
  }

  /** Commits a new planning revision of a company, which its live streams must receive. */
  async function commitRevision(companyId: string) {
    const planningRevisions = await app.container.make(PlanningRevisionService)
    return database.transaction((trx) => planningRevisions.advancePlanningRevision(trx, companyId))
  }

  for (const command of commands) {
    for (const { reason, roles } of [
      { reason: 'the caller is not a member there', roles: { editor: 'editor' } },
      {
        reason: 'the caller cannot manage members there',
        roles: { admin: 'editor', editor: 'editor' },
      },
      { reason: 'the target ranks higher there', roles: { admin: 'admin', editor: 'owner' } },
    ] satisfies { reason: string; roles: { admin?: Role; editor: Role } }[]) {
      test(`${command.name} is refused whole without authority in another company: ${reason}`, async ({
        client,
        assert,
        cleanup,
        db,
      }) => {
        const people = await company()
        await joinSecondCompany(people, roles)
        const caller = await signInThroughRoute(client, 'diana.prince@wayne.example')
        const first = await signInThroughRoute(client, 'clark.kent@wayne.example')
        const second = await signInThroughRoute(client, 'clark.kent@wayne.example')
        const streams = {
          'a-studio': await openPlanningStream(first.cookie, 'a-studio', cleanup),
          'b-studio': await openPlanningStream(second.cookie, 'b-studio', cleanup),
        }
        const memberships = await readMemberships(people.editor.id)

        const refused = await command.send(client, caller.cookie, people.editor.id)
        refused.assertStatus(403)
        // The account-wide rule refused it: the caller's role in this company allows the command.
        assert.equal(firstError(refused).code, 'E_ACCESS_CONTROL_FORBIDDEN')

        for (const { cookie } of [first, second]) await assertSession(client, cookie, 200)
        assert.deepEqual(await readMemberships(people.editor.id), memberships)
        await db.assertMissing('audit_events', { subject_id: people.editor.id })
        for (const companyId of ['a-studio', 'b-studio'] as const) {
          assert.equal(await readPlanningRevision(companyId), 1)
          assert.equal(await commitRevision(companyId), 2)
          assert.equal(await streams[companyId].nextRevision(), 2)
        }
      })
    }

    test(`${command.name} ends the sessions and, at commit, the streams of the target in every company`, async ({
      client,
      assert,
      cleanup,
      swap,
      db,
    }) => {
      const people = await company()
      await joinSecondCompany(people, { admin: 'admin', editor: 'editor' })
      const memberships = await readMemberships(people.editor.id)
      const caller = await signInThroughRoute(client, 'diana.prince@wayne.example')
      const first = await signInThroughRoute(client, 'clark.kent@wayne.example')
      const second = await signInThroughRoute(client, 'clark.kent@wayne.example')
      const unrelated = await signInThroughRoute(client, 'barry.allen@wayne.example')
      const targetStreams = [
        await openPlanningStream(first.cookie, 'a-studio', cleanup),
        await openPlanningStream(second.cookie, 'b-studio', cleanup),
      ]
      const unrelatedStream = await openPlanningStream(unrelated.cookie, 'a-studio', cleanup)

      // The command's audit entry is its last write, so this holds the transaction before commit.
      const barrier = requestBarrier()
      cleanup(() => barrier.release())
      class HeldAudit extends AuditService {
        async writeAudit(...args: Parameters<AuditService['writeAudit']>): Promise<void> {
          await super.writeAudit(...args)
          if (args[1].action === command.action) await barrier.pause()
        }
      }
      swap(AuditService, new HeldAudit())

      const planningEvents = await app.container.make(PlanningEventsService)
      const pending = command.send(client, caller.cookie, people.editor.id)
      await barrier.entered()
      assert.equal(planningEvents.subscriberCount('a-studio'), 2)
      assert.equal(planningEvents.subscriberCount('b-studio'), 1)
      barrier.release()
      for (const stream of targetStreams) assert.isTrue(await stream.ends())
      const response = await pending
      response.assertStatus(200)

      for (const { cookie } of [first, second]) await assertSession(client, cookie, 401)
      await assertSession(client, caller.cookie, 200)
      assert.deepEqual(
        await readMemberships(people.editor.id),
        memberships.map((row) =>
          command.suspends && row.scope_id === 'a-studio' ? { ...row, status: 'suspended' } : row
        )
      )
      await db.assertHas('audit_events', { subject_id: people.editor.id }, 1)
      await db.assertHas(
        'audit_events',
        { scope_id: 'a-studio', action: command.action, subject_id: people.editor.id },
        1
      )
      const revision = command.suspends ? 2 : 1
      assert.equal(await readPlanningRevision('a-studio'), revision)
      assert.equal(await readPlanningRevision('b-studio'), 1)
      if (command.suspends) assert.equal(await unrelatedStream.nextRevision(), revision)
      await commitRevision('a-studio')
      assert.equal(await unrelatedStream.nextRevision(), revision + 1)
    })

    test(`${command.name} replayed after a later sign-in leaves that session and its stream`, async ({
      client,
      assert,
      cleanup,
      db,
    }) => {
      const people = await company()
      await joinSecondCompany(people, { admin: 'admin', editor: 'editor' })
      const caller = await signInThroughRoute(client, 'diana.prince@wayne.example')
      await signInThroughRoute(client, 'clark.kent@wayne.example')
      const identity = {
        'x-account-operation-id': 'member-sign-ins-command-0001',
        'idempotency-key': 'member-sign-ins-idempotency-0001',
      }
      const original = await command.send(client, caller.cookie, people.editor.id, identity)
      original.assertStatus(200)
      const revision = await readPlanningRevision('a-studio')

      const later = await signInThroughRoute(client, 'clark.kent@wayne.example')
      const stream = await openPlanningStream(later.cookie, 'b-studio', cleanup)
      const replay = await command.send(client, caller.cookie, people.editor.id, identity)
      replay.assertStatus(200)
      assert.deepEqual(replay.body(), original.body())

      await db.assertHas('audit_events', { subject_id: people.editor.id }, 1)
      assert.equal(await readPlanningRevision('a-studio'), revision)
      await assertSession(client, later.cookie, 200)
      await commitRevision('b-studio')
      assert.equal(await stream.nextRevision(), 2)
    })

    test(`${command.name} rolls back whole after a late failure, and streams stay open`, async ({
      client,
      assert,
      cleanup,
      swap,
      db,
    }) => {
      const people = await company()
      const memberships = await readMemberships(people.editor.id)
      const caller = await signInThroughRoute(client, 'diana.prince@wayne.example')
      const target = await signInThroughRoute(client, 'clark.kent@wayne.example')
      const stream = await openPlanningStream(target.cookie, 'a-studio', cleanup)
      // The command fails as late as it can: after its own audit entry is written.
      let written = false
      class FailingAudit extends AuditService {
        async writeAudit(...args: Parameters<AuditService['writeAudit']>): Promise<void> {
          await super.writeAudit(...args)
          if (args[1].action !== command.action) return
          written = true
          throw new Error('audit unavailable')
        }
      }
      swap(AuditService, new FailingAudit())

      const failed = await command.send(client, caller.cookie, people.editor.id)
      failed.assertStatus(500)
      assert.isTrue(written)
      await assertSession(client, target.cookie, 200)
      assert.deepEqual(await readMemberships(people.editor.id), memberships)
      assert.equal(await readPlanningRevision('a-studio'), 1)
      await db.assertMissing('audit_events', { subject_id: people.editor.id })
      await commitRevision('a-studio')
      assert.equal(await stream.nextRevision(), 2)
    })
  }

  test('suspending a suspended member again, or restoring them, leaves their sessions and streams', async ({
    client,
    assert,
    cleanup,
    db,
  }) => {
    const people = await company()
    // Neither request ends a sign-in, so the caller needs no authority in the second company.
    await joinSecondCompany(people, { editor: 'editor' })
    await database
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: people.editor.id })
      .update({ status: 'suspended' })
    const caller = await signInThroughRoute(client, 'diana.prince@wayne.example')
    const target = await signInThroughRoute(client, 'clark.kent@wayne.example')
    const stream = await openPlanningStream(target.cookie, 'b-studio', cleanup)
    const entry = { action: 'member.status_changed', subject_id: people.editor.id }

    for (const { status, revision } of [
      { status: 'suspended', revision: 1 },
      { status: 'active', revision: 2 },
    ] as const) {
      const response = await withSessionCookie(
        client.visit('api.member_status.update', {
          companyId: 'a-studio',
          userId: people.editor.id,
        }),
        caller.cookie
      )
        .json({ status })
        .send()
      response.assertStatus(200)
      assert.deepEqual(response.body().data, { userId: people.editor.id, status })
      assert.equal(await readPlanningRevision('a-studio'), revision)
      if (status === 'suspended') await db.assertMissing('audit_events', entry)
      else await db.assertHas('audit_events', entry, 1)
      await assertSession(client, target.cookie, 200)
      const committed = await commitRevision('b-studio')
      assert.equal(await stream.nextRevision(), committed)
    }
  })
})
