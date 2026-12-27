import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import { randomUUID } from 'node:crypto'
import { mock } from 'node:test'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import { withInvitationEvidence } from '@kevinjohn/adonisjs-account-admission'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import { fakeAdmission } from '@kevinjohn/adonisjs-account-admission/testing'
import { sqlTimestamp } from '@kevinjohn/adonisjs-account-kit/transaction'
import env from '#start/env'
import { execCommand } from '#tests/helpers/auth/commands'
import User from '#models/user'
import { MembershipFactory } from '#database/factories/membership_factory'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'
import { firstError } from '#tests/helpers/http_errors'
import {
  captureMail,
  clearIdentities,
  createIdentity,
  fixturePassword,
} from '#tests/helpers/identities'
import {
  createFixtureCompanyForOwner,
  resetAuthenticatedData,
  signedInAs,
  withSessionCookie,
} from '#tests/helpers/authenticated_data_fixture'
import { FALLBACK_PRESET_COLOR } from '@capacitylens/shared/lib/color'
import { buildCompanyExport } from '#services/export/company_export'
import { AuditService } from '#services/audit_service'
import { StateRepositoryService } from '#services/state_repository_service'

const stateRepository = new StateRepositoryService()

test.group('multi-company creation and isolation', (group) => {
  group.setup(() => freshDatabase())

  const readCompanyState = (companyId: string) =>
    stateRepository.readStateWithClient(db.connection(), companyId, true)

  const createPlanningEntity = (
    client: ApiClient,
    user: User,
    companyId: string,
    intent: Record<string, unknown>
  ) =>
    signedInAs(client.visit('api.planning_mutations.store', { companyId }), user)
      .json({ mutationId: randomUUID(), intent } as never)
      .send()

  test('an existing Owner creates an additional company via POST /api/v1/companies while non-Owners are refused', async ({
    client,
    assert,
  }) => {
    await resetState(false)
    await clearIdentities()
    const ownerId = await createIdentity('bruce@wayne.example', { name: 'Bruce Wayne' })
    const firstId = await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises')
    const owner = await User.findOrFail(ownerId)

    const adminId = await createIdentity('alfred@wayne.example', { name: 'Alfred Pennyworth' })
    const editorId = await createIdentity('dick@wayne.example', { name: 'Dick Grayson' })
    const viewerId = await createIdentity('tim@wayne.example', { name: 'Tim Drake' })
    const unassignedId = await createIdentity('stranger@wayne.example', { name: 'Stranger' })
    await MembershipFactory.merge({ scopeId: firstId, userId: adminId, role: 'admin' }).create()
    await MembershipFactory.merge({ scopeId: firstId, userId: editorId, role: 'editor' }).create()
    await MembershipFactory.merge({ scopeId: firstId, userId: viewerId, role: 'viewer' }).create()

    for (const userId of [adminId, editorId, viewerId, unassignedId]) {
      const denied = await signedInAs(
        client.visit('api.companies.store'),
        await User.findOrFail(userId)
      )
        .json({ name: 'Unauthorized Co' })
        .send()
      denied.assertStatus(403)
    }

    const created = await signedInAs(client.visit('api.companies.store'), owner)
      .json({ name: 'Justice League', weekStartsOn: 0, timeZone: 'America/New_York' })
      .send()
    created.assertStatus(201)
    const body = created.body().data
    assert.equal(body.name, 'Justice League')
    assert.equal(body.role, 'owner')
    assert.isString(body.id)
    assert.notEqual(body.id, firstId)

    const directory = await signedInAs(client.visit('api.companies.index'), owner).send()
    directory.assertStatus(200)
    assert.deepEqual(
      directory.body().data.map((entry: { id: string; name: string; role: string }) => ({
        id: entry.id,
        name: entry.name,
        role: entry.role,
      })),
      [
        { id: body.id, name: 'Justice League', role: 'owner' },
        { id: firstId, name: 'Wayne Enterprises', role: 'owner' },
      ]
    )

    const state = await readCompanyState(body.id)
    assert.equal(state.companies[0]?.weekStartsOn, 0)
    assert.equal(state.companies[0]?.timezone, 'America/New_York')
    assert.equal(state.clients.filter((row) => row.builtin).length, 1)
  })

  test('POST /api/v1/companies preserves first-company bootstrap when the installation is empty', async ({
    client,
    assert,
  }) => {
    await resetState(false)
    await clearIdentities()
    const firstUserId = await createIdentity('first@wayne.example', { name: 'First User' })
    const secondUserId = await createIdentity('second@wayne.example', { name: 'Second User' })

    // With two users and no company, nobody satisfies sole-user first-company bootstrap.
    const refused = await signedInAs(
      client.visit('api.companies.store'),
      await User.findOrFail(firstUserId)
    )
      .json({ name: 'Blocked Co' })
      .send()
    refused.assertStatus(409)
    assert.equal(firstError(refused).code, 'E_COMPANY_SETUP_UNAVAILABLE')

    await db.from('users').where('id', secondUserId).delete()

    const bootstrapped = await signedInAs(
      client.visit('api.companies.store'),
      await User.findOrFail(firstUserId)
    )
      .json({ name: 'First Co' })
      .send()
    bootstrapped.assertStatus(201)
    assert.equal(bootstrapped.body().data.name, 'First Co')
    assert.equal(bootstrapped.body().data.role, 'owner')
  })

  test('create and import return opaque conflicts that never reveal another company, and creates refuse non-UUID IDs', async ({
    client,
    assert,
  }) => {
    await resetState(false)
    await clearIdentities()
    const ownerAId = await createIdentity('owner-a@wayne.example', { name: 'Owner A' })
    const ownerBId = await createIdentity('owner-b@stark.example', { name: 'Owner B' })
    const companyA = await createFixtureCompanyForOwner(ownerAId, 'Company A')
    const companyB = await createFixtureCompanyForOwner(ownerBId, 'Company B')
    const ownerA = await User.findOrFail(ownerAId)
    const ownerB = await User.findOrFail(ownerBId)

    // Create base records in both companies with UUID IDs.
    const resourceA = randomUUID()
    const resourceB = randomUUID()
    const activityA = randomUUID()
    const activityB = randomUUID()
    const allocationA = randomUUID()
    const allocationB = randomUUID()
    const closureB = randomUUID()
    const clientB = randomUUID()

    for (const [owner, companyId, resId, actId, allocId] of [
      [ownerA, companyA, resourceA, activityA, allocationA],
      [ownerB, companyB, resourceB, activityB, allocationB],
    ] as const) {
      const resCreated = await createPlanningEntity(client, owner, companyId, {
        operation: 'resource.create',
        id: resId,
        fields: {
          kind: 'person',
          name: 'Planner',
          jobTitle: 'Planner',
          avatarUrl: null,
          disciplineId: null,
          employmentType: 'permanent',
          engagement: 'studio',
          workingHoursPerDay: 8,
          workingDays: [1, 2, 3, 4, 5],
          halfDays: [],
          projectId: null,
          color: FALLBACK_PRESET_COLOR,
          isFavourite: false,
          firstAvailableDate: null,
          lastAvailableDate: null,
        },
      })
      assert.equal(resCreated.status(), 200, JSON.stringify(resCreated.body()))
      const activityCreated = await createPlanningEntity(client, owner, companyId, {
        operation: 'catalogue.create',
        entity: {
          entity: 'activities',
          id: actId,
          fields: { name: 'Delivery', kind: 'internal', projectId: null, phaseId: null },
        },
      })
      activityCreated.assertStatus(200)
      const allocationCreated = await createPlanningEntity(client, owner, companyId, {
        operation: 'allocation.create',
        allocation: {
          id: allocId,
          resourceId: resId,
          activityId: actId,
          startDate: '2026-11-02',
          endDate: '2026-11-06',
          hoursPerDay: 8,
          status: 'confirmed',
        },
      })
      allocationCreated.assertStatus(200)
    }

    const closureCreated = await createPlanningEntity(client, ownerB, companyB, {
      operation: 'closure.create',
      id: closureB,
      fields: { name: 'Bank Holiday', startDate: '2026-12-25', endDate: '2026-12-25' },
    })
    closureCreated.assertStatus(200)
    const clientCreated = await createPlanningEntity(client, ownerB, companyB, {
      operation: 'catalogue.create',
      entity: {
        entity: 'clients',
        id: clientB,
        fields: { name: 'Rival Client', color: FALLBACK_PRESET_COLOR },
      },
    })
    clientCreated.assertStatus(200)

    // Same-company collision vs other-company collision return identical opaque replies.
    const sameCompanyCollision = await createPlanningEntity(client, ownerA, companyA, {
      operation: 'allocation.create',
      allocation: {
        id: allocationA,
        resourceId: resourceA,
        activityId: activityA,
        startDate: '2026-11-09',
        endDate: '2026-11-10',
        hoursPerDay: 8,
        status: 'confirmed',
      },
    })
    const foreignCompanyCollision = await createPlanningEntity(client, ownerA, companyA, {
      operation: 'allocation.create',
      allocation: {
        id: allocationB,
        resourceId: resourceA,
        activityId: activityA,
        startDate: '2026-11-09',
        endDate: '2026-11-10',
        hoursPerDay: 8,
        status: 'confirmed',
      },
    })
    sameCompanyCollision.assertStatus(422)
    foreignCompanyCollision.assertStatus(422)
    assert.deepEqual(foreignCompanyCollision.body(), sameCompanyCollision.body())
    assert.notMatch(
      JSON.stringify(foreignCompanyCollision.body()),
      /other company|another company/i
    )

    // Other create entity types also return the same opaque refusal on foreign IDs.
    const foreignClosure = await createPlanningEntity(client, ownerA, companyA, {
      operation: 'closure.create',
      id: closureB,
      fields: { name: 'Holiday', startDate: '2026-12-25', endDate: '2026-12-25' },
    })
    foreignClosure.assertStatus(422)
    assert.deepEqual(foreignClosure.body(), sameCompanyCollision.body())

    const foreignClient = await createPlanningEntity(client, ownerA, companyA, {
      operation: 'catalogue.create',
      entity: {
        entity: 'clients',
        id: clientB,
        fields: { name: 'Client', color: FALLBACK_PRESET_COLOR },
      },
    })
    foreignClient.assertStatus(422)
    assert.deepEqual(foreignClient.body(), sameCompanyCollision.body())

    // Non-UUID IDs are rejected by validation before any database lookup.
    for (const intent of [
      {
        operation: 'allocation.create',
        allocation: {
          id: 'short-id-1',
          resourceId: resourceA,
          activityId: activityA,
          startDate: '2026-11-09',
          endDate: '2026-11-10',
          hoursPerDay: 8,
          status: 'confirmed',
        },
      },
      {
        operation: 'closure.create',
        id: 'short-closure',
        fields: { name: 'Holiday', startDate: '2026-12-25', endDate: '2026-12-25' },
      },
      {
        operation: 'catalogue.create',
        entity: {
          entity: 'clients',
          id: 'short-client',
          fields: { name: 'Client', color: FALLBACK_PRESET_COLOR },
        },
      },
    ]) {
      const rejected = await createPlanningEntity(client, ownerA, companyA, intent)
      rejected.assertStatus(422)
      assert.equal(firstError(rejected).code, 'E_VALIDATION_ERROR')
    }

    // Import preview collision returns an opaque conflict without mentioning another company.
    const companyBExport = buildCompanyExport(await readCompanyState(companyB), {
      companyId: companyB,
      completeness: 'full',
    })
    const preview = await signedInAs(client.visit('api.import_previews.store'), ownerA)
      .json({ companyId: companyA, document: companyBExport })
      .send()
    preview.assertStatus(409)
    assert.equal(firstError(preview).code, 'E_IMPORT_ID_COLLISION')
    assert.notMatch(
      String(firstError(preview).message),
      /another company|other company|this server/i
    )
  })

  test('verifies export/import, diagnostics, and masquerade isolation across two companies', async ({
    client,
    assert,
  }) => {
    const { cookie, userId } = await resetAuthenticatedData(client, true)
    const owner = await User.findOrFail(userId)

    // Export of a-studio includes only a-studio rows, never a-loft.
    const exportA = await signedInAs(
      client.visit('api.company_export.show', { companyId: 'a-studio' }),
      owner
    ).send()
    exportA.assertStatus(200)
    const exportedDoc = exportA.body() as unknown as { data: { companies: Array<{ id: string }> } }
    assert.equal(exportedDoc.data.companies.length, 1)
    assert.equal(exportedDoc.data.companies[0]?.id, 'a-studio')

    // Re-importing a-studio's own export leaves a-loft completely untouched.
    const loftBefore = await readCompanyState('a-loft')
    const revisionRow = await db
      .from('company_planning_revisions')
      .where('company_id', 'a-studio')
      .select('revision')
      .first()
    const baseRevision = Number(revisionRow?.revision ?? 0)
    const preview = await withSessionCookie(client.visit('api.import_previews.store'), cookie)
      .json({ companyId: 'a-studio', document: exportedDoc })
      .send()
    preview.assertStatus(200)
    const confirm = await withSessionCookie(
      client.visit('api.password_confirmations.store'),
      cookie
    )
      .json({
        action: 'import',
        companyId: 'a-studio',
        intent: { baseRevision, documentDigest: preview.body().data.documentDigest },
        password: fixturePassword,
      })
      .send()
    confirm.assertStatus(200)
    const applied = await withSessionCookie(client.visit('api.imports.store'), cookie)
      .json({
        companyId: 'a-studio',
        document: exportedDoc,
        baseRevision,
        confirmationId: confirm.body().data.confirmationId,
      })
      .send()
    applied.assertStatus(200)
    assert.deepEqual(await readCompanyState('a-loft'), loftBefore)

    // Diagnostics: Viewer of both companies is refused; Owner of one company and Viewer of another is allowed.
    const viewerBothId = await createIdentity('viewer-both@wayne.example', { name: 'Viewer Both' })
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: viewerBothId,
      role: 'viewer',
    }).create()
    await MembershipFactory.merge({
      scopeId: 'a-loft',
      userId: viewerBothId,
      role: 'viewer',
    }).create()
    const diagDenied = await signedInAs(
      client.visit('api.diagnostics.show'),
      await User.findOrFail(viewerBothId)
    ).send()
    diagDenied.assertStatus(403)

    const mixedId = await createIdentity('mixed@wayne.example', { name: 'Mixed Role' })
    await MembershipFactory.merge({ scopeId: 'a-studio', userId: mixedId, role: 'viewer' }).create()
    await MembershipFactory.merge({ scopeId: 'a-loft', userId: mixedId, role: 'admin' }).create()
    const diagAllowed = await signedInAs(
      client.visit('api.diagnostics.show'),
      await User.findOrFail(mixedId)
    ).send()
    diagAllowed.assertStatus(200)

    // Masquerade: Owner of both companies viewing as a Viewer who belongs ONLY to a-studio
    // can read a-studio as Viewer, cannot read a-loft, and cannot create a third company.
    const studioViewerId = await createIdentity('studio-viewer@wayne.example', {
      name: 'Studio Viewer',
    })
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: studioViewerId,
      role: 'viewer',
    }).create()

    const started = await withSessionCookie(
      client.visit('api.masquerade.store', { companyId: 'a-studio' }),
      cookie
    )
      .json({ targetUserId: studioViewerId })
      .send()
    started.assertStatus(200)
    const startedData = started.body().data
    assert.isTrue(startedData.active)
    const masqToken = startedData.masqueradeToken

    const studioRead = await client
      .visit('api.planning.show', { companyId: 'a-studio' })
      .withCookie('adonis-session', cookie)
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', masqToken)
      .send()
    studioRead.assertStatus(200)

    const loftRead = await client
      .visit('api.planning.show', { companyId: 'a-loft' })
      .withCookie('adonis-session', cookie)
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', masqToken)
      .send()
    loftRead.assertStatus(403)

    const blockedCreate = await client
      .visit('api.companies.store')
      .withCookie('adonis-session', cookie)
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', masqToken)
      .json({ name: 'Masquerade Co' })
      .send()
    blockedCreate.assertStatus(403)
  })

  test('isolates invitations and admission queues across two companies', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    using mail = captureMail()
    env.set('CAPACITYLENS_MAIL_HOST', 'mail.wayne.example')
    await resetState(false)
    await clearIdentities()

    const ownerAId = await createIdentity('alice@alpha.example', { name: 'Alice Alpha' })
    const ownerBId = await createIdentity('bob@beta.example', { name: 'Bob Beta' })
    const adminAId = await createIdentity('admin-a@alpha.example', { name: 'Admin Alpha' })
    const companyA = await createFixtureCompanyForOwner(ownerAId, 'Alpha Studio')
    const companyB = await createFixtureCompanyForOwner(ownerBId, 'Beta Agency')
    await MembershipFactory.merge({ scopeId: companyA, userId: adminAId, role: 'admin' }).create()

    const ownerA = await User.findOrFail(ownerAId)
    const ownerB = await User.findOrFail(ownerBId)
    const adminA = await User.findOrFail(adminAId)

    // Invitation preview resolves the invited company's own name and id.
    const inviteB = await signedInAs(client.visit('api.invitations.store'), ownerB)
      .json({ companyId: companyB, role: 'editor', email: 'invitee-b@beta.example' })
      .send()
    inviteB.assertStatus(201)
    const inviteBToken = mail.tokenFor('invitee-b@beta.example')
    const previewB = await client
      .visit('api.invitation_links.show')
      .header('sec-fetch-site', 'same-origin')
      .json({ token: inviteBToken })
      .send()
    previewB.assertStatus(200)
    assert.deepEqual(previewB.body().data, {
      companyId: companyB,
      companyName: 'Beta Agency',
      role: 'editor',
      email: 'invitee-b@beta.example',
    })

    // Even a dual-company manager cannot revoke or resend Company B's invitation through Company
    // A's route, and the answer is the one a missing invitation gets.
    await MembershipFactory.merge({ scopeId: companyB, userId: ownerAId, role: 'admin' }).create()
    const inviteBId = (inviteB.body().data as { id: number }).id
    for (const route of ['api.invitations.destroy', 'api.invitation_deliveries.store'] as const) {
      const [foreign, missing] = [
        await signedInAs(client.visit(route, { companyId: companyA, id: inviteBId }), ownerA),
        await signedInAs(client.visit(route, { companyId: companyA, id: 999_999 }), ownerA),
      ].map((response) => ({
        status: response.status(),
        body: response.body() as unknown,
        cacheControl: response.header('cache-control'),
      }))
      assert.equal(missing.status, 404)
      assert.deepEqual(foreign, missing)
    }
    await db.from('memberships').where({ scope_id: companyB, user_id: ownerAId }).delete()
    // Its own company's route does resend it.
    const resentB = await signedInAs(
      client.visit('api.invitation_deliveries.store', { companyId: companyB, id: inviteBId }),
      ownerB
    ).send()
    resentB.assertStatus(200)

    // Admin A invites Carol to Company A, then Admin A is demoted before Carol accepts:
    // Carol has a Company A membership and waits for admission approval.
    const inviteA = await signedInAs(client.visit('api.invitations.store'), adminA)
      .json({ companyId: companyA, role: 'editor', email: 'carol@alpha.example' })
      .send()
    inviteA.assertStatus(201)
    const inviteAToken = mail.tokenFor('carol@alpha.example')
    await db
      .from('memberships')
      .where({ scope_id: companyA, user_id: adminAId })
      .update({ role: 'viewer' })

    const accepted = await client
      .visit('api.invitation_acceptances.store')
      .header('sec-fetch-site', 'same-origin')
      .header('user-agent', 'CapacityLensTest/1.0')
      .json({ token: inviteAToken, name: 'Carol Danvers', password: 'krypton-password-2026' })
      .send()
    assert.equal(accepted.status(), 201, JSON.stringify(accepted.body()))
    const carol = await User.findByOrFail('email', 'carol@alpha.example')

    const requested = await signedInAs(client.visit('api.admission_requests.store'), carol).send()
    requested.assertStatus(200)

    // Company B's Owner does NOT see Carol in either scoped or unscoped admission listings.
    const bobScoped = await signedInAs(
      client.visit('api.admission_requests.index').qs({ companyId: companyB, status: 'pending' }),
      ownerB
    ).send()
    bobScoped.assertStatus(200)
    assert.deepEqual(bobScoped.body().data, [])

    const bobUnscoped = await signedInAs(
      client.visit('api.admission_requests.index').qs({ status: 'pending' }),
      ownerB
    ).send()
    bobUnscoped.assertStatus(200)
    assert.deepEqual(bobUnscoped.body().data, [])

    // Company B's Owner cannot read Company A's admission queue or approve/reject Carol.
    const bobCrossQueue = await signedInAs(
      client.visit('api.admission_requests.index').qs({ companyId: companyA, status: 'pending' }),
      ownerB
    ).send()
    bobCrossQueue.assertStatus(403)

    const bobDecide = await signedInAs(
      client.visit('api.admission_decisions.store', { userId: carol.id }),
      ownerB
    )
      .json({ decision: 'approve', companyId: companyB })
      .send()
    bobDecide.assertStatus(403)

    const bobDecideUnscoped = await signedInAs(
      client.visit('api.admission_decisions.store', { userId: carol.id }),
      ownerB
    )
      .json({ decision: 'approve' })
      .send()
    bobDecideUnscoped.assertStatus(403)

    // An unknown company is refused the same way, for a real and an unknown account alike.
    for (const userId of [carol.id, 'nobody']) {
      const unknownCompany = await signedInAs(
        client.visit('api.admission_decisions.store', { userId }),
        ownerB
      )
        .json({ decision: 'approve', companyId: 'no-such-company' })
        .send()
      unknownCompany.assertStatus(403)
    }

    // Company A's Owner sees Carol and approves her cleanly without granting Company B access.
    const aliceQueue = await signedInAs(
      client.visit('api.admission_requests.index').qs({ companyId: companyA, status: 'pending' }),
      ownerA
    ).send()
    aliceQueue.assertStatus(200)
    assert.deepEqual(
      aliceQueue.body().data.map((item: { email: string }) => item.email),
      ['carol@alpha.example']
    )

    const aliceApprove = await signedInAs(
      client.visit('api.admission_decisions.store', { userId: carol.id }),
      ownerA
    )
      .json({ decision: 'approve', companyId: companyA })
      .send()
    aliceApprove.assertStatus(200)

    await dbAssert.assertHas('memberships', { user_id: carol.id, scope_id: companyA })
    await dbAssert.assertMissing('memberships', { user_id: carol.id, scope_id: companyB })

    // An open sign-up approved by Company A's Owner with companyId=companyA joins ONLY Company A.
    const openUserId = await createIdentity('open@example.com', {
      name: 'Open User',
      admitted: false,
    })
    const openUser = await User.findOrFail(openUserId)
    const openRequest = await signedInAs(
      client.visit('api.admission_requests.store'),
      openUser
    ).send()
    openRequest.assertStatus(200)

    const approveOpen = await signedInAs(
      client.visit('api.admission_decisions.store', { userId: openUserId }),
      ownerA
    )
      .json({ decision: 'approve', companyId: companyA })
      .send()
    approveOpen.assertStatus(200)

    await dbAssert.assertHas('memberships', {
      user_id: openUserId,
      scope_id: companyA,
      role: 'viewer',
    })
    await dbAssert.assertMissing('memberships', { user_id: openUserId, scope_id: companyB })
  })

  test('a grant missed on approval is made later for the company the approver chose', async ({
    client,
    assert,
    swap,
    cleanup,
    db: dbAssert,
  }) => {
    await resetState(false)
    await clearIdentities()
    const approverId = await createIdentity('alice@alpha.example')
    const ownerId = await createIdentity('bob@beta.example')
    const chosen = await createFixtureCompanyForOwner(ownerId, 'Alpha Studio')
    await MembershipFactory.merge({ scopeId: chosen, userId: approverId, role: 'admin' }).create()
    const other = await createFixtureCompanyForOwner(approverId, 'Beta Agency')
    const failedId = await createIdentity('failed@example.com', { admitted: false })
    const refusedId = await createIdentity('refused@example.com', { admitted: false })
    const approver = await User.findOrFail(approverId)
    const approve = async (userId: string) => {
      const approved = await signedInAs(
        client.visit('api.admission_decisions.store', { userId }),
        approver
      )
        .json({ decision: 'approve', companyId: chosen })
        .send()
      approved.assertStatus(200)
      await dbAssert.assertMissing('memberships', { user_id: userId })
    }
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
    await approve(failedId)
    // The other person is not admitted at approval, as when their domain is not allowed yet.
    const fake = await fakeAdmission(app, { isAdmitted: async () => false })
    cleanup(() => fake.restore())
    await approve(refusedId)
    fake.restore()
    // The approver then manages only the other company.
    await db.from('memberships').where({ scope_id: chosen, user_id: approverId }).delete()

    for (const userId of [failedId, refusedId]) {
      const session = await signedInAs(
        client.visit('api.session.show'),
        await User.findOrFail(userId)
      ).send()
      session.assertStatus(200)
      assert.isFalse(session.body().data.membershipRequired)
      await dbAssert.assertHas('memberships', { user_id: userId, scope_id: chosen })
      await dbAssert.assertMissing('memberships', { user_id: userId, scope_id: other })
    }
  })

  test('a missed approval grant never joins another company the approver manages', async ({
    client,
    assert,
    cleanup,
    db: dbAssert,
  }) => {
    await resetState(false)
    await clearIdentities()
    const approverId = await createIdentity('alice@alpha.example')
    const otherOwnerId = await createIdentity('bob@beta.example')
    const companyA = await createFixtureCompanyForOwner(approverId, 'Alpha Studio')
    const companyB = await createFixtureCompanyForOwner(otherOwnerId, 'Beta Agency')
    const personId = await createIdentity('open@example.com', { admitted: false })
    // An approval that recorded no company.
    await admission.approve({ actorId: approverId, userId: personId, credential: 'trusted' })
    // The approver then loses Alpha Studio and manages only Beta Agency.
    await db.from('memberships').where({ scope_id: companyA, user_id: approverId }).delete()
    await MembershipFactory.merge({ scopeId: companyB, userId: approverId, role: 'admin' }).create()
    const warn = mock.method(logger, 'warn')
    cleanup(() => warn.mock.restore())

    const session = await signedInAs(
      client.visit('api.session.show'),
      await User.findOrFail(personId)
    ).send()

    session.assertStatus(200)
    assert.isTrue(session.body().data.membershipRequired)
    await dbAssert.assertMissing('memberships', { user_id: personId })
    assert.deepEqual(
      warn.mock.calls.map((call) => (call.arguments[0] as { code?: string }).code),
      ['ADMISSION_MEMBERSHIP_RETRY_COMPANY_UNKNOWN']
    )
  })

  test('a company-scoped request list pages by 25 and skips other companies people', async ({
    client,
    assert,
  }) => {
    await resetState(false)
    await clearIdentities()
    const ownerAId = await createIdentity('alice@alpha.example')
    const ownerBId = await createIdentity('bob@beta.example')
    const companyA = await createFixtureCompanyForOwner(ownerAId, 'Alpha Studio')
    const companyB = await createFixtureCompanyForOwner(ownerBId, 'Beta Agency')
    const ownerA = await User.findOrFail(ownerAId)
    // Oldest first: 24 visible, one in the other company, 26 visible, then only the other company's.
    const queue = [
      ...Array.from({ length: 24 }, () => 'open' as const),
      'foreign' as const,
      ...Array.from({ length: 26 }, () => 'open' as const),
      ...Array.from({ length: 26 }, () => 'foreign' as const),
    ]
    const requestedAt = sqlTimestamp(db.connection(), DateTime.utc())
    const visible: string[] = []
    for (const [index, kind] of queue.entries()) {
      const email = `${kind}-${index}@example.com`
      const userId = await createIdentity(email, { admitted: false })
      await db.table('account_admissions').insert({
        user_id: userId,
        requested_at: requestedAt,
        created_at: requestedAt,
        updated_at: requestedAt,
      })
      if (kind === 'open') visible.push(email)
      else await MembershipFactory.merge({ scopeId: companyB, userId, role: 'viewer' }).create()
    }

    const pages: string[][] = []
    let cursor: string | null = null
    do {
      const listed = await signedInAs(
        client
          .visit('api.admission_requests.index')
          .qs({ companyId: companyA, status: 'pending', ...(cursor ? { cursor } : {}) }),
        ownerA
      ).send()
      listed.assertStatus(200)
      pages.push(listed.body().data.map((item: { email: string }) => item.email))
      cursor = (listed.body().metadata as { nextCursor: string | null }).nextCursor
    } while (cursor)

    // The last page can be empty: only the other company's people remain after the second.
    assert.isTrue(pages.every((page) => page.length <= 25))
    assert.deepEqual(pages.flat(), visible)
  }).timeout(60_000)

  test('a request list hides invitation details of people who also belong to another company', async ({
    client,
    assert,
  }) => {
    await resetState(false)
    await clearIdentities()
    const ownerAId = await createIdentity('alice@alpha.example')
    const ownerBId = await createIdentity('bob@beta.example')
    const companyA = await createFixtureCompanyForOwner(ownerAId, 'Alpha Studio')
    const companyB = await createFixtureCompanyForOwner(ownerBId, 'Beta Agency')
    for (const [email, companies] of [
      ['alpha-only@example.com', [companyA]],
      ['both@example.com', [companyA, companyB]],
    ] as const) {
      const userId = await createIdentity(email)
      const invitation = { id: 1, email, role: 'admin', inviterId: null, scope: null }
      await db.transaction((trx) =>
        withInvitationEvidence()({ id: userId } as never, invitation as never, trx)
      )
      for (const scopeId of companies)
        await MembershipFactory.merge({ scopeId, userId, role: 'viewer' }).create()
    }

    const listed = await signedInAs(
      client.visit('api.admission_requests.index').qs({ companyId: companyA, status: 'approved' }),
      await User.findOrFail(ownerAId)
    ).send()

    listed.assertStatus(200)
    const invitedRoles = Object.fromEntries(
      listed.body().data.map((item) => [item.email, item.invitation?.role ?? null])
    )
    assert.equal(invitedRoles['alpha-only@example.com'], 'admin')
    assert.isNull(invitedRoles['both@example.com'])
  })

  test('an open sign-up is one request shared by every company, and approval joins only the approving one', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    await resetState(false)
    await clearIdentities()
    const ownerAId = await createIdentity('alice@alpha.example')
    const ownerBId = await createIdentity('bob@beta.example')
    const companyA = await createFixtureCompanyForOwner(ownerAId, 'Alpha Studio')
    const companyB = await createFixtureCompanyForOwner(ownerBId, 'Beta Agency')
    const managers = [
      { owner: await User.findOrFail(ownerAId), companyId: companyA },
      { owner: await User.findOrFail(ownerBId), companyId: companyB },
    ] as const
    const [alpha, beta] = managers
    const personId = await createIdentity('open@example.com', { admitted: false })
    const person = await User.findOrFail(personId)
    const requested = await signedInAs(client.visit('api.admission_requests.store'), person).send()
    requested.assertStatus(200)
    const listedIn = async (status: 'pending' | 'rejected') => {
      const companies: string[] = []
      for (const { owner, companyId } of managers) {
        const listed = await signedInAs(
          client.visit('api.admission_requests.index').qs({ companyId, status }),
          owner
        ).send()
        listed.assertStatus(200)
        if (listed.body().data.length > 0) companies.push(companyId)
      }
      return companies
    }
    const decide = (
      { owner, companyId }: (typeof managers)[number],
      decision: 'approve' | 'reject'
    ) =>
      signedInAs(client.visit('api.admission_decisions.store', { userId: personId }), owner)
        .json({ decision, companyId })
        .send()

    assert.deepEqual(await listedIn('pending'), [companyA, companyB])
    const declined = await decide(beta, 'reject')
    declined.assertStatus(200)
    assert.deepEqual(await listedIn('pending'), [])
    assert.deepEqual(await listedIn('rejected'), [companyA, companyB])
    const approved = await decide(alpha, 'approve')
    approved.assertStatus(200)
    assert.deepEqual(await listedIn('rejected'), [])
    await dbAssert.assertHas('memberships', { user_id: personId, scope_id: companyA })
    await dbAssert.assertMissing('memberships', { user_id: personId, scope_id: companyB })
  })

  test('an operator approval in several companies can be withdrawn so a company can approve the person', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    await resetState(false)
    await clearIdentities()
    const ownerId = await createIdentity('alice@alpha.example')
    const companyId = await createFixtureCompanyForOwner(ownerId, 'Alpha Studio')
    await createFixtureCompanyForOwner(ownerId, 'Beta Agency')
    const owner = await User.findOrFail(ownerId)
    const personId = await createIdentity('open@example.com', { admitted: false })
    await admission.operator.approve({ email: 'open@example.com' })

    const joined = await signedInAs(
      client.visit('api.memberships.store'),
      await User.findOrFail(personId)
    ).send()
    joined.assertStatus(409)
    assert.equal(firstError(joined).code, 'E_MULTIPLE_COMPANIES')
    for (const status of ['pending', 'rejected', 'revoked'] as const) {
      const listed = await signedInAs(
        client.visit('api.admission_requests.index').qs({ companyId, status }),
        owner
      ).send()
      assert.deepEqual(listed.body().data, [])
    }
    const approve = () =>
      signedInAs(client.visit('api.admission_decisions.store', { userId: personId }), owner)
        .json({ decision: 'approve', companyId })
        .send()
    const refused = await approve()
    refused.assertStatus(409)
    assert.equal(firstError(refused).code, 'E_ADMISSION_INVALID_TRANSITION')

    const withdrawn = await execCommand('admission:revoke', ['Open@Example.com'])
    withdrawn.assertSucceeded()
    const approved = await approve()
    approved.assertStatus(200)
    await dbAssert.assertHas('memberships', { user_id: personId, scope_id: companyId })

    // Once a member, only Suspend cuts them off.
    const member = await execCommand('admission:revoke', ['open@example.com'])
    member.assertFailed()
    assert.isTrue(await admission.isAdmitted(personId))
  })
})
