import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import User from '#models/user'
import { MemberResourceFactory } from '#database/factories/member_resource_factory'
import { MembershipFactory } from '#database/factories/membership_factory'
import { ResourceFactory } from '#database/factories/resource_factory'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'
import { createFixtureCompanyForOwner, signedInAs } from '#tests/helpers/authenticated_data_fixture'
import {
  captureMail,
  clearIdentities,
  createIdentity,
  signInThroughRoute,
} from '#tests/helpers/identities'
import { firstError } from '#tests/helpers/http_errors'

test.group('GET /api/v1/companies/:companyId/team', (group) => {
  const companyId = 'a-studio'
  const ownerEmail = 'bruce.wayne@wayne.example'

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  test('returns members, open invitations and admission requests ordered pending first for an Owner or Admin', async ({
    client,
    assert,
  }) => {
    using mail = captureMail()
    const ownerId = await createIdentity(ownerEmail, { name: 'Bruce Wayne' })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
    const owner = await User.findOrFail(ownerId)

    const adminId = await createIdentity('barbara.gordon@wayne.example', {
      name: 'Barbara Gordon',
    })
    await MembershipFactory.merge({ scopeId: companyId, userId: adminId, role: 'admin' }).create()
    const admin = await User.findOrFail(adminId)

    const resource = await ResourceFactory.merge({
      companyId,
      name: 'Dick Grayson',
      kind: 'person',
    }).create()

    // Pending invitation.
    const invited = await signedInAs(client.visit('api.invitations.store'), owner)
      .json({ companyId, email: 'tim.drake@wayne.example', role: 'editor' })
      .send()
    invited.assertStatus(201)
    assert.isString(mail.tokenFor('tim.drake@wayne.example'))

    // Admission requests across pending and rejected statuses (inserted rejected first to assert ordering).
    const rejectedUserId = await createIdentity('jason.todd@wayne.example', {
      name: 'Jason Todd',
      admitted: false,
    })
    const rejectedUser = await User.findOrFail(rejectedUserId)
    await signedInAs(client.visit('api.admission_requests.store'), rejectedUser).send()
    const decided = await signedInAs(
      client.visit('api.admission_decisions.store', { userId: rejectedUserId }),
      owner
    )
      .json({ decision: 'reject' })
      .send()
    decided.assertStatus(200)

    const pendingUserId = await createIdentity('stephanie.brown@wayne.example', {
      name: 'Stephanie Brown',
      admitted: false,
    })
    const pendingUser = await User.findOrFail(pendingUserId)
    const requested = await signedInAs(
      client.visit('api.admission_requests.store'),
      pendingUser
    ).send()
    requested.assertStatus(200)

    for (const caller of [owner, admin]) {
      const response = await signedInAs(client.visit('api.team.show', { companyId }), caller).send()
      response.assertStatus(200)
      const body = response.body().data

      assert.sameMembers(
        body.members.map((member: { userId: string }) => member.userId),
        [ownerId, adminId]
      )
      assert.isFalse(body.signInTrackingEnabled)
      assert.deepEqual(body.resourceCandidates, [
        { resourceId: resource.id, label: 'Dick Grayson' },
      ])
      assert.lengthOf(body.invites, 1)
      assert.equal(body.invites[0]?.preauthEmail, 'tim.drake@wayne.example')
      assert.equal(body.invites[0]?.role, 'editor')

      assert.deepEqual(
        body.admissionRequests.map(
          (entry: { userId: string; approval: string }) => `${entry.userId}:${entry.approval}`
        ),
        [`${pendingUserId}:pending`, `${rejectedUserId}:rejected`]
      )
    }
  })

  test('refuses editor, viewer, non-members, unauthenticated and view-as callers', async ({
    client,
    assert,
  }) => {
    const ownerId = await createIdentity(ownerEmail, { name: 'Bruce Wayne' })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
    const owner = await User.findOrFail(ownerId)

    const editorId = await createIdentity('clark.kent@wayne.example', { name: 'Clark Kent' })
    await MembershipFactory.merge({ scopeId: companyId, userId: editorId, role: 'editor' }).create()
    const editor = await User.findOrFail(editorId)

    const viewerId = await createIdentity('diana.prince@wayne.example', { name: 'Diana Prince' })
    await MembershipFactory.merge({ scopeId: companyId, userId: viewerId, role: 'viewer' }).create()
    const viewer = await User.findOrFail(viewerId)

    const outsiderId = await createIdentity('lex.luthor@luthor.example', { name: 'Lex Luthor' })
    const outsider = await User.findOrFail(outsiderId)

    const unauthenticated = await client.visit('api.team.show', { companyId }).send()
    unauthenticated.assertStatus(401)

    for (const caller of [editor, viewer, outsider]) {
      const refused = await signedInAs(client.visit('api.team.show', { companyId }), caller).send()
      refused.assertStatus(403)
      assert.equal(firstError(refused).code, 'E_IDENTITY_AUTHORIZATION_DENIED')
    }

    const wrongCompany = await signedInAs(
      client.visit('api.team.show', { companyId: 'other-company' }),
      owner
    ).send()
    wrongCompany.assertStatus(403)

    // Ensure session revocation is observed even if a stale cookie is reused.
    const { cookieHeader } = await signInThroughRoute(client, ownerEmail)
    const active = await client
      .visit('api.team.show', { companyId })
      .header('cookie', cookieHeader)
      .send()
    active.assertStatus(200)

    await db.from('account_sessions').where('user_id', ownerId).delete()
    const revoked = await client
      .visit('api.team.show', { companyId })
      .header('cookie', cookieHeader)
      .send()
    revoked.assertStatus(401)

    // View-as mode is refused outright by the `sensitive()` middleware.
    const masqueradeStatus = await signedInAs(client.visit('api.masquerade.show'), owner).send()
    const token = masqueradeStatus.body().data.masqueradeToken as string
    const started = await signedInAs(client.visit('api.masquerade.store', { companyId }), owner)
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', token)
      .json({ targetUserId: viewerId })
      .send()
    started.assertStatus(200)

    const underViewAs = await signedInAs(client.visit('api.team.show', { companyId }), owner).send()
    underViewAs.assertStatus(403)
    assert.equal(firstError(underViewAs).code, 'E_MASQUERADE_ACTION_BLOCKED')
  })

  test('projects mayMasquerade per member according to the caller role, target status and self', async ({
    client,
    assert,
  }) => {
    const ownerId = await createIdentity(ownerEmail, { name: 'Bruce Wayne' })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
    const owner = await User.findOrFail(ownerId)

    const adminId = await createIdentity('barbara.gordon@wayne.example', {
      name: 'Barbara Gordon',
    })
    await MembershipFactory.merge({ scopeId: companyId, userId: adminId, role: 'admin' }).create()
    const admin = await User.findOrFail(adminId)

    const peerAdminId = await createIdentity('dick.grayson@wayne.example', {
      name: 'Dick Grayson',
    })
    await MembershipFactory.merge({
      scopeId: companyId,
      userId: peerAdminId,
      role: 'admin',
    }).create()

    const editorId = await createIdentity('clark.kent@wayne.example', { name: 'Clark Kent' })
    await MembershipFactory.merge({ scopeId: companyId, userId: editorId, role: 'editor' }).create()

    const suspendedId = await createIdentity('jason.todd@wayne.example', { name: 'Jason Todd' })
    await MembershipFactory.merge({
      scopeId: companyId,
      userId: suspendedId,
      role: 'viewer',
      status: 'suspended',
    }).create()

    const byUser = (members: Array<{ userId: string; mayMasquerade: boolean }>) =>
      Object.fromEntries(members.map((member) => [member.userId, member.mayMasquerade]))

    const ownerRead = await signedInAs(client.visit('api.team.show', { companyId }), owner).send()
    ownerRead.assertStatus(200)
    assert.deepEqual(byUser(ownerRead.body().data.members), {
      [ownerId]: false,
      [adminId]: true,
      [peerAdminId]: true,
      [editorId]: true,
      [suspendedId]: false,
    })

    const adminRead = await signedInAs(client.visit('api.team.show', { companyId }), admin).send()
    adminRead.assertStatus(200)
    assert.deepEqual(byUser(adminRead.body().data.members), {
      [ownerId]: false,
      [adminId]: false,
      [peerAdminId]: true,
      [editorId]: true,
      [suspendedId]: false,
    })
  })

  test('refuses a database holding a second company', async ({ client, assert }) => {
    const ownerId = await createIdentity(ownerEmail, { name: 'Bruce Wayne' })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
    const owner = await User.findOrFail(ownerId)
    const rivalId = await createIdentity('lex.luthor@luthor.example', { name: 'Lex Luthor' })
    await createFixtureCompanyForOwner(rivalId, 'LexCorp', 'b-lexcorp')

    const refused = await signedInAs(client.visit('api.team.show', { companyId }), owner).send()
    refused.assertStatus(409)
    assert.equal(firstError(refused).code, 'E_MULTIPLE_COMPANIES')
  })
})

test.group('GET /api/v1/companies/:companyId/team member pages', (group) => {
  const companyId = 'a-studio'
  const ownerEmail = 'bruce.wayne@wayne.example'

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  interface PagedMember {
    userId: string
    name: string | null
    role: string
    status: string
  }

  // Twenty-nine editors named Editor 01 to Editor 29, so the active section spans two pages.
  async function seedLargeCompany() {
    const ownerId = await createIdentity(ownerEmail, { name: 'Bruce Wayne' })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
    const owner = await User.findOrFail(ownerId)
    const adminId = await createIdentity('zatanna.zatara@wayne.example', { name: 'Zatanna Zatara' })
    await MembershipFactory.merge({ scopeId: companyId, userId: adminId, role: 'admin' }).create()
    const editorIds: string[] = []
    for (let index = 1; index <= 28; index++) {
      const label = String(index).padStart(2, '0')
      const editorId = await createIdentity(`editor.${label}@wayne.example`, {
        name: `Editor ${label}`,
      })
      await MembershipFactory.merge({
        scopeId: companyId,
        userId: editorId,
        role: 'editor',
      }).create()
      editorIds.push(editorId)
    }
    const suspendedId = await createIdentity('jason.todd@wayne.example', { name: 'Jason Todd' })
    await MembershipFactory.merge({
      scopeId: companyId,
      userId: suspendedId,
      role: 'viewer',
      status: 'suspended',
    }).create()
    return { owner, ownerId, adminId, editorIds, suspendedId }
  }

  test('pages each section by role, then name, then id, and clamps a page past the end', async ({
    client,
    assert,
  }) => {
    const { owner, ownerId, adminId, editorIds, suspendedId } = await seedLargeCompany()
    const read = (query: Record<string, string>) =>
      signedInAs(client.visit('api.team.show', { companyId }).qs(query), owner).send()

    const first = await read({})
    first.assertStatus(200)
    const firstBody = first.body().data
    assert.deepEqual(firstBody.memberPages, {
      active: { currentPage: 1, perPage: 25, total: 30 },
      inactive: { currentPage: 1, perPage: 25, total: 1 },
    })
    assert.deepEqual(
      firstBody.members.map((member: PagedMember) => member.userId),
      [ownerId, adminId, ...editorIds.slice(0, 23), suspendedId]
    )
    assert.equal(firstBody.viewerRole, 'owner')

    const second = await read({ activePage: '2' })
    second.assertStatus(200)
    assert.deepEqual(second.body().data.memberPages.active, {
      currentPage: 2,
      perPage: 25,
      total: 30,
    })
    assert.deepEqual(
      second.body().data.members.map((member: PagedMember) => member.userId),
      [...editorIds.slice(23), suspendedId]
    )

    const pastEnd = await read({ activePage: '9', inactivePage: '4' })
    pastEnd.assertStatus(200)
    assert.deepEqual(pastEnd.body().data.memberPages, {
      active: { currentPage: 2, perPage: 25, total: 30 },
      inactive: { currentPage: 1, perPage: 25, total: 1 },
    })
    assert.deepEqual(pastEnd.body().data.members, second.body().data.members)
  })

  test('searches names and emails without case and treats wildcards as text', async ({
    client,
    assert,
  }) => {
    const { owner, editorIds, suspendedId } = await seedLargeCompany()
    const read = (search: string, activePage?: string) =>
      signedInAs(
        client
          .visit('api.team.show', { companyId })
          .qs(activePage ? { search, activePage } : { search }),
        owner
      ).send()

    const byName = await read('  editor 1')
    byName.assertStatus(200)
    assert.deepEqual(
      byName.body().data.members.map((member: PagedMember) => member.userId),
      editorIds.slice(9, 19)
    )
    assert.deepEqual(byName.body().data.memberPages, {
      active: { currentPage: 1, perPage: 25, total: 10 },
      inactive: { currentPage: 1, perPage: 25, total: 0 },
    })

    const byEmail = await read('JASON.TODD@')
    assert.deepEqual(
      byEmail.body().data.members.map((member: PagedMember) => member.userId),
      [suspendedId]
    )
    assert.equal(byEmail.body().data.memberPages.active.total, 0)

    // A search narrows the section before its page is chosen, so page 2 of ten clamps to page 1.
    const clamped = await read('editor 1', '2')
    assert.equal(clamped.body().data.memberPages.active.currentPage, 1)
    assert.lengthOf(clamped.body().data.members, 10)

    for (const wildcard of ['%', '_', '\\']) {
      const literal = await read(wildcard)
      literal.assertStatus(200)
      assert.lengthOf(literal.body().data.members, 0, `${wildcard} matches only itself`)
    }
  })

  test('searches and orders names without regard to accents or case', async ({
    client,
    assert,
  }) => {
    const { owner } = await seedLargeCompany()
    const accentedIds: string[] = []
    for (const [email, name] of [
      ['e.prince@wayne.example', 'Élodie Prince'],
      ['emile.zatara@wayne.example', 'Émile Zatara'],
    ]) {
      const userId = await createIdentity(email, { name })
      await MembershipFactory.merge({ scopeId: companyId, userId, role: 'viewer' }).create()
      accentedIds.push(userId)
    }
    const plainId = await createIdentity('diana.prince@wayne.example', { name: 'Diana Prince' })
    await MembershipFactory.merge({ scopeId: companyId, userId: plainId, role: 'viewer' }).create()
    const lastId = await createIdentity('zod@wayne.example', { name: 'Zod' })
    await MembershipFactory.merge({ scopeId: companyId, userId: lastId, role: 'viewer' }).create()
    const read = (query: Record<string, string>) =>
      signedInAs(client.visit('api.team.show', { companyId }).qs(query), owner).send()

    const found = await read({ search: 'elodie' })
    found.assertStatus(200)
    assert.deepEqual(
      found.body().data.members.map((member: PagedMember) => member.userId),
      [accentedIds[0]]
    )

    const secondPage = await read({ activePage: '2' })
    secondPage.assertStatus(200)
    assert.deepEqual(
      secondPage
        .body()
        .data.members.filter(
          (member: PagedMember) => member.role === 'viewer' && member.status === 'active'
        )
        .map((member: PagedMember) => member.name),
      ['Diana Prince', 'Élodie Prince', 'Émile Zatara', 'Zod']
    )
  })

  test('returns off-page links, the reader role and every ownership candidate', async ({
    client,
    assert,
  }) => {
    const { owner, adminId, editorIds } = await seedLargeCompany()
    const resource = await ResourceFactory.merge({
      companyId,
      name: 'Dick Grayson',
      kind: 'person',
    }).create()
    const lastEditorId = editorIds.at(-1) as string
    await MemberResourceFactory.merge({
      companyId,
      userId: lastEditorId,
      resourceId: resource.id,
      revision: 'test',
    }).create()

    const response = await signedInAs(
      client.visit('api.team.show', { companyId }).qs({ search: 'Editor 01' }),
      owner
    ).send()
    response.assertStatus(200)
    const body = response.body().data
    assert.notInclude(
      body.members.map((member: PagedMember) => member.userId),
      lastEditorId
    )
    assert.deepEqual(body.linkedResourceIds, [resource.id])
    assert.deepEqual(
      body.ownershipCandidates.map((member: PagedMember) => member.userId),
      [adminId]
    )
    assert.equal(body.viewerRole, 'owner')
  })

  test('refuses a page below one, an overlong search and control characters before reading', async ({
    client,
  }) => {
    const { owner } = await seedLargeCompany()
    for (const query of [
      { activePage: '0' },
      { inactivePage: '1.5' },
      { search: 'x'.repeat(201) },
      { search: '\u0000' },
      { search: 'bruce\u007f' },
    ]) {
      const refused = await signedInAs(
        client.visit('api.team.show', { companyId }).qs(query),
        owner
      ).send()
      refused.assertStatus(422)
    }
  })
})
