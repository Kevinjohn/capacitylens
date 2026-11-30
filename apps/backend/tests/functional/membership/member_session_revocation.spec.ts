import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import type { ApiClient, ApiRequest } from '@japa/api-client'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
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
import type User from '#models/user'
import { AuditService } from '#services/audit_service'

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

async function revocationAudits(userId: string) {
  return db
    .from('audit_entries')
    .where({ company_id: 'a-studio', operation: 'member.sessions.revoke', entity_id: userId })
}

test.group('member session revocation', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
  })

  test('an Owner or Admin ends the sessions of a member they manage, and no one else may', async ({
    client,
    assert,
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
    const audited = await db
      .from('audit_entries')
      .where({ company_id: 'a-studio', operation: 'member.sessions.revoke' })
      .orderBy('created_at')
      .select('actor_id', 'entity', 'entity_id')
    assert.sameDeepMembers(
      audited,
      cases
        .filter(([, , status]) => status === 200)
        .map(([caller, target]) => ({
          actor_id: people[caller].id,
          entity: 'member',
          entity_id: people[target].id,
        }))
    )
    // A member of another company is unknown here, and that company's Owner keeps their sessions.
    const foreign = await revoke(client, people.owner, people.outsider.id, 'b-studio').send()
    foreign.assertStatus(403)
  })

  test("the target's next request is refused 401 while the caller stays signed in", async ({
    client,
    assert,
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
        client.visit('api.company_state.show').qs({ companyId: 'a-studio' }),
        cookie
      ).send()
      planning.assertStatus(401)
    }
    await assertSession(client, caller.cookie, 200)
    const [entry] = await revocationAudits(people.editor.id)
    assert.include(entry, {
      actor_id: people.admin.id,
      entity: 'member',
      entity_id: people.editor.id,
    })
    // The target signs in again with their password.
    await signInThroughRoute(client, 'clark.kent@wayne.example')
  })

  test('a repeated request replays its result once, and a reused key for another member conflicts', async ({
    client,
    assert,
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
    assert.lengthOf(await revocationAudits(people.editor.id), 1)

    const reused = await revoke(client, people.owner, people.viewer.id).headers(identity).send()
    reused.assertStatus(409)
    assert.equal(firstError(reused).code, 'E_IDEMPOTENCY_CONFLICT')
    assert.lengthOf(await revocationAudits(people.viewer.id), 0)
  })

  test('the revocation rolls back with its audit entry', async ({ client, assert, cleanup }) => {
    const people = await company()
    const target = await signInThroughRoute(client, 'clark.kent@wayne.example')
    // Only the product's own entry fails, after the Account Kit has deleted the sign-ins.
    class FailingAudit extends AuditService {
      async writeAudit(...args: Parameters<AuditService['writeAudit']>): Promise<void> {
        if (args[1].action === 'member.sessions.revoke') throw new Error('audit unavailable')
        return super.writeAudit(...args)
      }
    }
    app.container.swap(AuditService, () => new FailingAudit())
    cleanup(() => app.container.restore(AuditService))

    const failed = await revoke(client, people.owner, people.editor.id).send()
    failed.assertStatus(500)
    app.container.restore(AuditService)
    await assertSession(client, target.cookie, 200)
    assert.lengthOf(await revocationAudits(people.editor.id), 0)
    assert.lengthOf(await db.from('audit_entries').where('entity_id', people.editor.id), 0)
  })

  test('view-as mode refuses the revocation and leaves the sessions', async ({
    client,
    assert,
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
    assert.lengthOf(await revocationAudits(people.editor.id), 0)
  })

  test('the route refuses a body and malformed identifiers without side effects', async ({
    client,
    assert,
  }) => {
    const people = await company()
    const withBody = await revoke(client, people.owner, people.editor.id)
      .json({ userId: people.viewer.id } as never)
      .send()
    withBody.assertStatus(422)
    const malformed = await revoke(client, people.owner, 'bad.id').send()
    malformed.assertStatus(422)
    assert.lengthOf(
      await db.from('audit_entries').where({ operation: 'member.sessions.revoke' }),
      0
    )
  })
})
