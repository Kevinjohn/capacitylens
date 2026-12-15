import { randomUUID } from 'node:crypto'
import { mock } from 'node:test'
import type { ApiResponse } from '@japa/api-client'
import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import type { TestContext } from '@japa/runner/core'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import { TransactionManager } from '@kevinjohn/adonisjs-account-kit/transaction'
import { AuditService } from '#services/audit_service'
import { AdmissionMembershipService } from '#services/membership/admission_membership_service'
import limiter from '@adonisjs/limiter/services/main'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { E_ACCOUNT_KIT_POST_COMMIT } from '@kevinjohn/adonisjs-account-kit/errors'
import { resetState } from '#tests/helpers/state_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { withSessionCookie } from '#tests/helpers/authenticated_data_fixture'
import {
  captureMail,
  clearIdentities,
  createIdentity,
  signInThroughRoute,
  expectStatus,
} from '#tests/helpers/identities'
import {
  companyId,
  person,
  password,
  decisions,
  withdrawApproval,
  as,
  planning,
  company,
  invitedIdentity,
} from '#tests/helpers/auth/admission'
import { errorBody, firstError } from '#tests/helpers/http_errors'

test.group('admission and membership completion', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  test('signed-out status reports the sign-in code and whether operator setup is needed', async ({
    client,
    assert,
  }) => {
    using mail = captureMail()
    const entry = {
      code: 'E_SIGN_IN_REQUIRED',
      message: 'Sign-in required.',
      passwordResetEmail: true,
    }
    const first = await client.visit('api.session.show').send()
    first.assertStatus(401)
    assert.deepEqual(first.body(), { errors: [{ ...entry, needsSetup: true }] })

    await createIdentity(person)
    const existing = await client.visit('api.session.show').send()
    existing.assertStatus(401)
    assert.deepEqual(existing.body(), { errors: [entry] })
    assert.equal(mail.count(person), 0)
  })

  test("a pending person requests admission, and the Owner's approval grants the invited role once", async ({
    client: api,
    db: dbAssert,
    assert,
  }) => {
    const ownerUser = await company()
    const userId = await invitedIdentity('editor')
    const user = await User.findOrFail(userId)
    const status = await as(user).get(api.visit('api.admission.show'))
    status.assertStatus(200)
    assert.isFalse(status.body().data.decision.admitted)
    await expectStatus(planning(api, user), 403)
    await expectStatus(as(user).post(api.visit('api.memberships.store')), 403)
    const requested = await as(user).post(api.visit('api.admission_requests.store'))
    requested.assertStatus(200)
    assert.isString(requested.body().data.requestedAt)
    const pending = await as(ownerUser).get(
      api.visit('api.admission_requests.index').qs({ status: 'pending' })
    )
    pending.assertStatus(200)
    assert.deepEqual(
      pending.body().data.map((item: { userId: string }) => String(item.userId)),
      [userId]
    )
    // The SPA reads the cursor from `metadata`; a single page ends with a null cursor.
    assert.deepEqual(pending.body().metadata, { nextCursor: null })
    const revision = async () => {
      const row = await db.from('company_planning_revisions').where('company_id', companyId).first()
      return Number(row?.revision)
    }
    const membershipRequired = async () => {
      const me = await as(user).get(api.visit('api.session.show'))
      return me.body().data.membershipRequired
    }
    const before = await revision()
    const approved = await as(ownerUser).post(
      api.visit('api.admission_decisions.store', { userId }),
      { decision: 'approve' }
    )
    approved.assertStatus(200)
    assert.equal(approved.body().data.approval.status, 'approved')
    // Approval grants the membership: no join step, and the Owner sees the member at once.
    await dbAssert.assertHas('memberships', {
      scope_id: companyId,
      user_id: userId,
      role: 'editor',
      status: 'active',
    })
    await dbAssert.assertHas('audit_entries', {
      company_id: companyId,
      actor_id: ownerUser.id,
      operation: 'admission.completed',
      entity_id: userId,
    })
    assert.equal(await revision(), before + 1)
    assert.isFalse(await membershipRequired())
    // The membership step stays as a fallback and changes nothing now.
    const again = await as(user).post(api.visit('api.memberships.store'))
    assert.deepEqual(again.body().data, { companyId, role: 'editor', created: false })
    assert.equal(await revision(), before + 1)
    await expectStatus(planning(api, user), 200)
  })

  /** The service's grant on approval, run the way the decision runs it after commit. */
  const grantOnApproval = async (userId: string, actorId: string) => {
    const memberships = await app.container.make(AdmissionMembershipService)
    return new TransactionManager(db).run((trx) =>
      memberships.grantMembershipOnApproval(userId, actorId, trx)
    )
  }

  test('approval never restores a suspended membership', async ({
    client: api,
    db: dbAssert,
    assert,
  }) => {
    const ownerUser = await company()
    const userId = await createIdentity(person, { password, admitted: false })
    await MembershipFactory.merge({
      scopeId: companyId,
      userId,
      role: 'editor',
      status: 'suspended',
    }).create()
    const approved = await as(ownerUser).post(
      api.visit('api.admission_decisions.store', { userId }),
      { decision: 'approve' }
    )
    approved.assertStatus(200)
    assert.equal(approved.body().data.approval.status, 'approved')
    await dbAssert.assertHas('memberships', {
      user_id: userId,
      status: 'suspended',
      role: 'editor',
    })
    await dbAssert.assertMissing('audit_entries', {
      operation: 'admission.completed',
      entity_id: userId,
    })
    // The existing row is left alone rather than refused, so nothing is reported as a failure.
    assert.isNull(await grantOnApproval(userId, String(ownerUser.id)))
  })

  test('approval grants no membership while admission still refuses the person', async ({
    db: dbAssert,
    assert,
  }) => {
    const ownerUser = await company()
    // Not approved: the grant follows admission, not the decision that called it.
    const userId = await createIdentity(person, { password, admitted: false })
    assert.isNull(await grantOnApproval(userId, String(ownerUser.id)))
    await dbAssert.assertMissing('memberships', { user_id: userId })
  })

  /**
   * Approves `userId` as the Owner while the grant's own audit entry fails once, so the grant's
   * transaction rolls back after the approval committed; later writes succeed.
   */
  const approveWithFailedGrant = async (
    {
      client: api,
      assert,
      swap,
      db: dbAssert,
    }: Pick<TestContext, 'client' | 'assert' | 'swap' | 'db'>,
    ownerUser: User,
    userId: string
  ) => {
    let failures = 1
    class FailingAudit extends AuditService {
      async writeAudit(...args: Parameters<AuditService['writeAudit']>): Promise<void> {
        if (args[1].action === 'admission.completed' && failures-- > 0) {
          throw new Error('audit unavailable')
        }
        return super.writeAudit(...args)
      }
    }
    swap(AuditService, new FailingAudit())
    const approved = await as(ownerUser).post(
      api.visit('api.admission_decisions.store', { userId }),
      { decision: 'approve' }
    )
    approved.assertStatus(200)
    assert.equal(approved.body().data.approval.status, 'approved')
    await dbAssert.assertMissing('memberships', { user_id: userId })
  }

  const planningRevision = async () => {
    const row = await db.from('company_planning_revisions').where('company_id', companyId).first()
    return Number(row?.revision)
  }

  const completions = async (userId: string) =>
    db
      .from('audit_entries')
      .where({ operation: 'admission.completed', entity_id: userId })
      .select('actor_id', 'company_id')

  test("a grant that failed after approval is made on the person's next session read", async ({
    client: api,
    db: dbAssert,
    assert,
    swap,
  }) => {
    const ownerUser = await company()
    const userId = await invitedIdentity('editor')
    await approveWithFailedGrant({ client: api, assert, swap, db: dbAssert }, ownerUser, userId)
    const before = await planningRevision()
    const user = await User.findOrFail(userId)
    const me = await as(user).get(api.visit('api.session.show'))
    me.assertStatus(200)
    assert.isFalse(me.body().data.membershipRequired)
    // The same grant as approval: the invited role, audited against the approver.
    await dbAssert.assertHas('memberships', {
      scope_id: companyId,
      user_id: userId,
      role: 'editor',
      status: 'active',
    })
    assert.deepEqual(await completions(userId), [
      { actor_id: String(ownerUser.id), company_id: companyId },
    ])
    assert.equal(await planningRevision(), before + 1)
    // Later reads and the membership step change nothing.
    await expectStatus(as(user).get(api.visit('api.session.show')), 200)
    const again = await as(user).post(api.visit('api.memberships.store'))
    assert.deepEqual(again.body().data, { companyId, role: 'editor', created: false })
    await dbAssert.assertHas(
      'audit_entries',
      { operation: 'admission.completed', entity_id: userId },
      1
    )
    assert.equal(await planningRevision(), before + 1)
    await expectStatus(planning(api, user), 200)
  })

  test('a missed grant whose approving Admin was deleted is logged and left to the membership step', async ({
    client: api,
    db: dbAssert,
    assert,
    swap,
    cleanup,
  }) => {
    await company()
    const adminId = await createIdentity('diana.prince@wayne.example')
    await MembershipFactory.merge({ scopeId: companyId, userId: adminId, role: 'admin' }).create()
    const userId = await invitedIdentity('editor')
    const adminUser = await User.findOrFail(adminId)
    await approveWithFailedGrant({ client: api, assert, swap, db: dbAssert }, adminUser, userId)
    // The Admin leaves the company and deletes their account before the person signs in again.
    await db.from('memberships').where('user_id', adminId).delete()
    await db.from('users').where('id', adminId).delete()
    await dbAssert.assertHas('account_admissions', {
      user_id: userId,
      approval_actor_kind: 'user',
      approval_actor_id: null,
    })
    // An operator approval records no approver either, and is not a missed grant.
    const operatorApprovedId = await createIdentity('barry.allen@wayne.example')
    const warn = mock.method(logger, 'warn')
    cleanup(() => warn.mock.restore())

    for (const id of [operatorApprovedId, userId]) {
      const me = await as(await User.findOrFail(id)).get(api.visit('api.session.show'))
      me.assertStatus(200)
      assert.isTrue(me.body().data.membershipRequired)
      await dbAssert.assertMissing('memberships', { user_id: id })
    }
    assert.deepEqual(
      warn.mock.calls.map((call) => (call.arguments[0] as { code?: string }).code),
      ['ADMISSION_MEMBERSHIP_RETRY_APPROVER_DELETED']
    )
  })

  test('concurrent session reads after a failed grant create one membership', async ({
    client: api,
    db: dbAssert,
    assert,
    swap,
  }) => {
    const ownerUser = await company()
    const userId = await createIdentity(person, { password, admitted: false })
    await approveWithFailedGrant({ client: api, assert, swap, db: dbAssert }, ownerUser, userId)
    const before = await planningRevision()
    const user = await User.findOrFail(userId)
    const reads = await Promise.all(
      [1, 2, 3].map(() => as(user).get(api.visit('api.session.show')))
    )
    for (const read of reads) {
      read.assertStatus(200)
      assert.isFalse(read.body().data.membershipRequired)
    }
    await dbAssert.assertHas('memberships', { user_id: userId }, 1)
    await dbAssert.assertHas('memberships', { user_id: userId, role: 'viewer', status: 'active' })
    await dbAssert.assertHas(
      'audit_entries',
      { operation: 'admission.completed', entity_id: userId },
      1
    )
    assert.equal(await planningRevision(), before + 1)
  })

  test('a session read grants nothing to a person no Owner or Admin approved', async ({
    client: api,
    db: dbAssert,
    assert,
  }) => {
    const ownerUser = await company()
    // An open sign-up still waiting for a decision.
    const waitingId = await createIdentity(person, { password, admitted: false })
    const waiting = await User.findOrFail(waitingId)
    await expectStatus(as(waiting).post(api.visit('api.admission_requests.store')), 200)
    // A decision recorded by the Owner that is not an approval.
    const rejectedId = await createIdentity('diana.prince@wayne.example', {
      password,
      admitted: false,
    })
    await expectStatus(
      as(ownerUser).post(api.visit('api.admission_decisions.store', { userId: rejectedId }), {
        decision: 'reject',
      }),
      200
    )
    // An operator approval records no approver and leaves the person to the membership step.
    const operatorId = await createIdentity('barry.allen@wayne.example', { password })
    const before = await planningRevision()
    for (const [userId, admitted] of [
      [waitingId, false],
      [rejectedId, false],
      [operatorId, true],
    ] as const) {
      const me = await as(await User.findOrFail(userId)).get(api.visit('api.session.show'))
      me.assertStatus(200)
      assert.equal(me.body().data.admission.admitted, admitted)
      assert.equal(me.body().data.membershipRequired, admitted)
      await dbAssert.assertMissing('memberships', { user_id: userId })
      await dbAssert.assertMissing('audit_entries', {
        operation: 'admission.completed',
        entity_id: userId,
      })
    }
    assert.equal(await planningRevision(), before)
  })

  test('a session read leaves an approved suspended membership suspended', async ({
    client: api,
    db: dbAssert,
    assert,
  }) => {
    const ownerUser = await company()
    const userId = await createIdentity(person, { password, admitted: false })
    await MembershipFactory.merge({
      scopeId: companyId,
      userId,
      role: 'editor',
      status: 'suspended',
    }).create()
    await expectStatus(
      as(ownerUser).post(api.visit('api.admission_decisions.store', { userId }), {
        decision: 'approve',
      }),
      200
    )
    const before = await planningRevision()
    const me = await as(await User.findOrFail(userId)).get(api.visit('api.session.show'))
    me.assertStatus(200)
    await dbAssert.assertHas('memberships', { user_id: userId }, 1)
    await dbAssert.assertHas('memberships', {
      user_id: userId,
      role: 'editor',
      status: 'suspended',
    })
    await dbAssert.assertMissing('audit_entries', {
      operation: 'admission.completed',
      entity_id: userId,
    })
    assert.equal(await planningRevision(), before)
  })

  test('operator admission recovery preserves credentials after bootstrap stops partway', async ({
    client: api,
    assert,
    db: dbAssert,
  }) => {
    const recoveryEmail = 'admin@admin.admin'
    const recoveryUserId = await createIdentity(recoveryEmail, {
      name: 'Bruce Wayne',
      password,
      admitted: false,
    })
    const recoveryUser = await User.findOrFail(recoveryUserId)
    const pending = await as(recoveryUser).get(api.visit('api.admission.show'))
    pending.assertStatus(200)
    assert.isFalse(pending.body().data.decision.admitted)
    // Invitation evidence is not required; approval is the only unmet requirement.
    assert.notProperty(pending.body().data.decision.requirements, 'invitation')
    assert.isFalse(pending.body().data.decision.requirements.approval.met)
    await admission.operator.approve({ email: recoveryEmail })

    const secondSignIn = await signInThroughRoute(api, recoveryEmail, password)
    const admitted = await withSessionCookie(
      api.visit('api.admission.show'),
      secondSignIn.cookie
    ).send()
    admitted.assertStatus(200)
    assert.isTrue(admitted.body().data.decision.admitted)
    await dbAssert.assertHas('users', { email: recoveryEmail }, 1)
  })

  test('evidence without an assignable role is granted as Viewer, never as Owner', async ({
    client: api,
    db: dbAssert,
  }) => {
    const ownerUser = await company()
    const userId = await invitedIdentity('owner')
    await as(ownerUser).post(api.visit('api.admission_decisions.store', { userId }), {
      decision: 'approve',
    })
    await dbAssert.assertHas('memberships', { user_id: userId, role: 'viewer', status: 'active' })
  })

  test('rejection and a withdrawn approval deny company data on the next request', async ({
    client: api,
  }) => {
    const ownerUser = await company()
    const userId = await invitedIdentity('viewer')
    const decide = (decision: (typeof decisions)[number]) =>
      as(ownerUser).post(api.visit('api.admission_decisions.store', { userId }), { decision })
    await expectStatus(decide('reject'), 200)
    // One session throughout: each decision must reach a sign-in that already exists.
    const { cookie } = await signInThroughRoute(api, person, password)
    const planningOnSession = () =>
      withSessionCookie(api.visit('api.planning.show', { companyId }), cookie).send()
    await expectStatus(planningOnSession(), 403)
    await expectStatus(decide('approve'), 200)
    await expectStatus(planningOnSession(), 200)
    await withdrawApproval(person)
    await expectStatus(planningOnSession(), 403)
  })

  test('completion never restores a suspended membership', async ({
    client: api,
    assert,
    db: dbAssert,
  }) => {
    await company()
    const userId = await createIdentity(person, { password })
    await MembershipFactory.merge({
      scopeId: companyId,
      userId,
      role: 'editor',
      status: 'suspended',
    }).create()
    const user = await User.findOrFail(userId)
    const refused = await as(user).post(api.visit('api.memberships.store'))
    refused.assertStatus(409)
    assert.equal(firstError(refused).code, 'E_MEMBERSHIP_SUSPENDED')
    await dbAssert.assertHas('memberships', { user_id: userId, status: 'suspended' })
  })

  test('an Admin whose approval was withdrawn can no longer list or decide admission', async ({
    client: api,
  }) => {
    await company()
    const userId = await invitedIdentity('viewer')
    const adminId = await createIdentity('diana.prince@wayne.example', { password })
    await MembershipFactory.merge({ scopeId: companyId, userId: adminId, role: 'admin' }).create()
    // The Admin's session predates the revocation, which must still reach it.
    const { cookie } = await signInThroughRoute(api, 'diana.prince@wayne.example', password)
    await expectStatus(
      withSessionCookie(api.visit('api.admission_requests.index'), cookie).send(),
      200
    )
    await withdrawApproval('diana.prince@wayne.example')
    await expectStatus(
      withSessionCookie(api.visit('api.admission_requests.index'), cookie).send(),
      403
    )
    await expectStatus(
      withSessionCookie(api.visit('api.admission_decisions.store', { userId }), cookie)
        .json({ decision: 'approve' })
        .send(),
      403
    )
  })

  test('a decision on a malformed account id answers the framework validation failure', async ({
    client: api,
    assert,
  }) => {
    const ownerUser = await company()
    for (const decision of decisions) {
      const response = await as(ownerUser).post(
        api.visit('api.admission_decisions.store', { userId: 'bad.id' }),
        { decision }
      )
      response.assertStatus(422)
      const { errors } = response.body() as { errors: Array<{ field: string; rule: string }> }
      assert.deepEqual(
        errors.map(({ field, rule }) => ({ field, rule })),
        [{ field: 'params.userId', rule: 'regex' }]
      )
    }
  })

  test('a decision outside approve and reject, withdrawal included, answers the framework validation failure', async ({
    client: api,
    assert,
  }) => {
    const ownerUser = await company()
    const userId = await invitedIdentity('viewer')
    for (const [body, rule] of [
      // Approval is for joining: Suspend is the one way to cut off a member (#2744).
      [{ decision: 'revoke' }, 'enum'],
      [{ decision: 'promote' }, 'enum'],
      [{}, 'required'],
    ] as const) {
      const response = await as(ownerUser).post(
        api.visit('api.admission_decisions.store', { userId }),
        body
      )
      response.assertStatus(422)
      const { errors } = response.body() as { errors: Array<{ field: string; rule: string }> }
      assert.deepEqual(
        errors.map((error) => ({ field: error.field, rule: error.rule })),
        [{ field: 'decision', rule }]
      )
    }
    // Neither refusal decided anything, so the first approval still applies.
    const approved = await as(ownerUser).post(
      api.visit('api.admission_decisions.store', { userId }),
      { decision: 'approve' }
    )
    approved.assertStatus(200)
    assert.equal(approved.body().data.approval.status, 'approved')
  })

  test('decision and listing refusals keep their status, with a product or package code', async ({
    client: api,
    assert,
  }) => {
    const ownerUser = await company()
    const userId = await invitedIdentity('viewer')
    const editorId = await createIdentity('barry.allen@wayne.example', { password })
    await MembershipFactory.merge({ scopeId: companyId, userId: editorId, role: 'editor' }).create()
    const editorUser = await User.findOrFail(editorId)
    const refusal = (response: ApiResponse) => ({
      status: response.status(),
      body: response.body() as unknown,
    })
    assert.deepEqual(
      refusal(
        await as(ownerUser).post(
          api.visit('api.admission_decisions.store', { userId: randomUUID() }),
          { decision: 'approve' }
        )
      ),
      {
        status: 404,
        body: {
          errors: [{ code: 'E_NOT_FOUND', message: 'Account request rejected.' }],
        },
      }
    )
    const approve = () =>
      as(ownerUser).post(api.visit('api.admission_decisions.store', { userId }), {
        decision: 'approve',
      })
    await expectStatus(approve(), 200)
    assert.deepEqual(refusal(await approve()), {
      status: 409,
      body: {
        errors: [
          {
            code: 'E_ADMISSION_INVALID_TRANSITION',
            message: 'Cannot approve an account whose approval is approved',
          },
        ],
      },
    })
    assert.deepEqual(
      refusal(
        await as(editorUser).post(api.visit('api.admission_decisions.store', { userId }), {
          decision: 'reject',
        })
      ),
      {
        status: 403,
        body: { errors: [{ code: 'E_ADMISSION_FORBIDDEN', message: 'Access denied' }] },
      }
    )
    assert.deepEqual(
      refusal(
        await as(ownerUser).get(api.visit('api.admission_requests.index').qs({ cursor: '' }))
      ),
      {
        status: 422,
        body: {
          errors: [{ code: 'E_VALIDATION_REFUSAL', message: 'Account request rejected.' }],
        },
      }
    )
  })

  test('Editors and Viewers cannot list or decide admission', async ({ client: api }) => {
    await company()
    const userId = await invitedIdentity('viewer')
    const editorId = await createIdentity('barry.allen@wayne.example', { password })
    await MembershipFactory.merge({ scopeId: companyId, userId: editorId, role: 'editor' }).create()
    const editorUser = await User.findOrFail(editorId)
    await expectStatus(as(editorUser).get(api.visit('api.admission_requests.index')), 403)
    await expectStatus(
      as(editorUser).post(api.visit('api.admission_decisions.store', { userId }), {
        decision: 'approve',
      }),
      403
    )
  })

  test('an Owner searches one status of the request list by email, a tab searched as a space', async ({
    client: api,
    assert,
  }) => {
    const ownerUser = await company()
    for (const email of ['stephanie.brown@wayne.example', 'cassandra.cain@wayne.example']) {
      const requester = await User.findOrFail(await createIdentity(email, { admitted: false }))
      await expectStatus(as(requester).post(api.visit('api.admission_requests.store')), 200)
    }
    const emails = async (search: string) => {
      const listed = await as(ownerUser).get(
        api.visit('api.admission_requests.index').qs({ status: 'pending', search })
      )
      listed.assertStatus(200)
      assert.deepEqual(listed.body().metadata, { nextCursor: null })
      return listed.body().data.map((item: { email: string }) => item.email)
    }

    assert.deepEqual(await emails('\tBROWN\t'), ['stephanie.brown@wayne.example'])
    assert.deepEqual(await emails('\t'), [
      'stephanie.brown@wayne.example',
      'cassandra.cain@wayne.example',
    ])
    assert.deepEqual(await emails('cassandra\tcain'), [])
  })

  test('the request list and decisions ask for the confirmed address the Team read asks for', async ({
    client: api,
  }) => {
    await company()
    const requesterId = await createIdentity('selina.kyle@wayne.example', { admitted: false })
    const adminId = await createIdentity('diana.prince@wayne.example', { verified: false })
    await MembershipFactory.merge({ scopeId: companyId, userId: adminId, role: 'admin' }).create()
    const admin = await User.findOrFail(adminId)
    await expectStatus(as(admin).get(api.visit('api.team.show', { companyId })), 403)
    await expectStatus(as(admin).get(api.visit('api.admission_requests.index')), 403)
    await expectStatus(
      as(admin).post(api.visit('api.admission_decisions.store', { userId: requesterId }), {
        decision: 'approve',
      }),
      403
    )
  })

  test('a caller without admission authority cannot tell which account ids exist', async ({
    client: api,
    assert,
  }) => {
    const ownerUser = await company()
    const userId = await invitedIdentity('viewer')
    const editorId = await createIdentity('barry.allen@wayne.example', { password })
    await MembershipFactory.merge({ scopeId: companyId, userId: editorId, role: 'editor' }).create()
    const editorUser = await User.findOrFail(editorId)
    const decide = (actor: User, target: string) =>
      as(actor).post(api.visit('api.admission_decisions.store', { userId: target }), {
        decision: 'approve',
      })
    const missing = randomUUID()
    for (const target of [userId, missing]) {
      const refused = await decide(editorUser, target)
      refused.assertStatus(403)
      assert.equal(firstError(refused).code, 'E_ADMISSION_FORBIDDEN')
    }
    await expectStatus(decide(ownerUser, missing), 404)
  })
})

test.group('address confirmation', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  test('an unconfirmed identity confirms its address with the emailed link and chooses its password', async ({
    client: api,
    assert,
  }) => {
    await company()
    const userId = await createIdentity(person, { password, verified: false })
    const user = await User.findOrFail(userId)
    const unavailable = await as(user).post(api.visit('api.email_verification_requests.store'))
    unavailable.assertStatus(503)
    assert.deepEqual(
      unavailable.body(),
      errorBody('E_MAIL_UNAVAILABLE', 'Email delivery is not configured. Ask your administrator.')
    )
    using mail = captureMail()
    await expectStatus(as(user).post(api.visit('api.email_verification_requests.store')), 200)
    const token = mail.tokenFor(person)
    const inspect = async () => {
      const response = await as(user).post(api.visit('api.email_verifications.show'), { token })
      return (response.body() as { data: { valid: boolean } }).data.valid
    }
    assert.isTrue(await inspect())
    assert.isTrue(await inspect(), 'inspection does not spend the link')
    const chosen = 'Q7v!m2Za'
    // Seven emoji are fourteen UTF-16 units but seven code points, below the eight-character minimum.
    for (const refused of ['😀'.repeat(7), 'a'.repeat(129)])
      await expectStatus(
        as(user).post(api.visit('api.email_verifications.update'), { token, password: refused }),
        422
      )
    const confirmed = await as(user).post(api.visit('api.email_verifications.update'), {
      token,
      password: chosen,
    })
    confirmed.assertStatus(200)
    assert.isFalse(await inspect())
    const signedIn = await signInThroughRoute(api, person, chosen)
    const me = await withSessionCookie(api.visit('api.session.show'), signedIn.cookie).send()
    assert.isTrue(me.body().data.emailVerified)
    const old = await api
      .visit('api.session.store')
      .header('sec-fetch-site', 'same-origin')
      .json({ email: person, password })
      .send()
    old.assertStatus(401)
  })

  test('a confirmation whose follow-up failed reports the committed result', async ({
    client: api,
    assert,
    cleanup,
  }) => {
    const original = accountKit.emailVerification.complete
    accountKit.emailVerification.complete = async () => {
      throw new E_ACCOUNT_KIT_POST_COMMIT('A follow-up failed.')
    }
    cleanup(() => {
      accountKit.emailVerification.complete = original
    })
    const confirmed = await api
      .visit('api.email_verifications.update')
      .header('sec-fetch-site', 'same-origin')
      .json({
        token: 'committed-token',
        password: 'confirmed-password-2026',
      })
      .send()
    confirmed.assertStatus(503)
    assert.equal(firstError(confirmed).code, 'E_VERIFICATION_COMMITTED')
  })

  test('a database holding two companies refuses membership completion and the company list', async ({
    client: api,
    assert,
  }) => {
    await resetState(true)
    const userId = await createIdentity(person, { password })
    const user = await User.findOrFail(userId)
    const completed = await as(user).post(api.visit('api.memberships.store'))
    completed.assertStatus(409)
    assert.equal(firstError(completed).code, 'E_MULTIPLE_COMPANIES')
    const companies = await as(user).get(api.visit('api.companies.index'))
    companies.assertStatus(409)
    assert.deepEqual(companies.body(), {
      errors: [
        {
          code: 'E_MULTIPLE_COMPANIES',
          message:
            'This installation has more than one company. Contact the administrator to resolve it.',
        },
      ],
    })
  })
  test('a sign-in revoked after the account gate cannot list or decide admissions', async ({
    client: api,
    assert,
    db: dbAssert,
    cleanup,
  }) => {
    const ownerUser = await company()
    const userId = await invitedIdentity('editor')
    await expectStatus(
      as(await User.findOrFail(userId)).post(api.visit('api.admission_requests.store')),
      200
    )
    // Ends the Owner's sign-ins once the gate has passed, just before Account Admission's own
    // transaction, where only the live credential recheck can still see it.
    const revokeFirst = <T extends (...args: never[]) => Promise<unknown>>(original: T) =>
      (async (...args: Parameters<T>) => {
        await db.from('account_sessions').where('user_id', String(ownerUser.id)).delete()
        return original.apply(admission, args)
      }) as T
    const list = mock.method(admission, 'list', revokeFirst(admission.list))
    const approve = mock.method(admission, 'approve', revokeFirst(admission.approve))
    cleanup(() => {
      list.mock.restore()
      approve.mock.restore()
    })

    const listed = await as(ownerUser).get(
      api.visit('api.admission_requests.index').qs({ status: 'pending' })
    )
    const decided = await as(ownerUser).post(
      api.visit('api.admission_decisions.store', { userId }),
      { decision: 'approve' }
    )

    // The Kit's own 401: the Team panel shows it, and the next session check offers sign-in.
    for (const response of [listed, decided]) {
      response.assertStatus(401)
      assert.equal(firstError(response).code, 'E_INVALID_CREDENTIALS')
    }
    assert.equal(list.mock.callCount(), 1)
    assert.equal(approve.mock.callCount(), 1)
    await dbAssert.assertHas('account_admissions', { user_id: userId, approval_status: null })
  })
})
