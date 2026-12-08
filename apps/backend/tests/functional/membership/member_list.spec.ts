import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import limiter from '@adonisjs/limiter/services/main'
import User from '#models/user'
import { MembershipFactory } from '#database/factories/membership_factory'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'
import { createFixtureCompanyForOwner, signedInAs } from '#tests/helpers/authenticated_data_fixture'
import { clearIdentities, createIdentity } from '#tests/helpers/identities'

test.group('GET /api/v1/companies/:companyId/members', (group) => {
  const companyId = 'a-studio'
  const ownerEmail = 'bruce.wayne@wayne.example'

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  // Twenty-eight editors named Editor 01 to Editor 28, so the active members span two pages.
  async function seedLargeCompany(client: ApiClient) {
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
    // Untyped, so the refusal test can send query strings the route's own type would reject.
    const list = (query: Record<string, string>) =>
      signedInAs(client.visit('api.members.index', { companyId }).qs(query as never), owner).send()
    return { owner, ownerId, adminId, editorIds, suspendedId, list }
  }

  const ids = (members: Array<{ userId: string }>) => members.map((member) => member.userId)
  interface OffsetMeta {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
    nextPageUrl: string | null
    previousPageUrl: string | null
  }
  // The serializer types metadata as offset or cursor metadata; this list always sends offset.
  const meta = (response: { body(): { metadata: unknown } }) =>
    response.body().metadata as OffsetMeta

  test('refuses an editor and a viewer', async ({ client }) => {
    const ownerId = await createIdentity(ownerEmail, { name: 'Bruce Wayne' })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
    for (const [email, name, role] of [
      ['clark.kent@wayne.example', 'Clark Kent', 'editor'],
      ['diana.prince@wayne.example', 'Diana Prince', 'viewer'],
    ] as const) {
      const userId = await createIdentity(email, { name })
      await MembershipFactory.merge({ scopeId: companyId, userId, role }).create()
      const response = await signedInAs(
        client.visit('api.members.index', { companyId }).qs({ status: 'active' }),
        await User.findOrFail(userId)
      ).send()
      response.assertStatus(403)
    }
  })

  test('lists one status a page at a time by role, then name, then id, and clamps a page past the end', async ({
    client,
    assert,
  }) => {
    const { ownerId, adminId, editorIds, suspendedId, list } = await seedLargeCompany(client)

    const first = await list({ status: 'active' })
    first.assertStatus(200)
    assert.deepEqual(ids(first.body().data), [ownerId, adminId, ...editorIds.slice(0, 23)])
    assert.deepInclude(meta(first), {
      total: 30,
      perPage: 25,
      currentPage: 1,
      lastPage: 2,
      nextPageUrl: `/api/v1/companies/${companyId}/members?status=active&page=2`,
      previousPageUrl: null,
    })

    const second = await list({ status: 'active', page: '2' })
    second.assertStatus(200)
    assert.deepEqual(ids(second.body().data), editorIds.slice(23))
    assert.equal(meta(second).currentPage, 2)

    const pastEnd = await list({ status: 'active', page: '9' })
    pastEnd.assertStatus(200)
    assert.equal(meta(pastEnd).currentPage, 2)
    assert.deepEqual(pastEnd.body().data, second.body().data)

    const suspended = await list({ status: 'suspended', page: '4' })
    suspended.assertStatus(200)
    assert.deepEqual(ids(suspended.body().data), [suspendedId])
    assert.deepInclude(meta(suspended), { total: 1, currentPage: 1, lastPage: 1 })
  })

  test('searches names and emails without case and treats wildcards as text', async ({
    client,
    assert,
  }) => {
    const { editorIds, suspendedId, list } = await seedLargeCompany(client)

    const byName = await list({ status: 'active', search: '  editor 1' })
    byName.assertStatus(200)
    assert.deepEqual(ids(byName.body().data), editorIds.slice(9, 19))
    assert.equal(meta(byName).total, 10)

    const byEmail = await list({ status: 'suspended', search: 'JASON.TODD@' })
    assert.deepEqual(ids(byEmail.body().data), [suspendedId])
    const notActive = await list({ status: 'active', search: 'JASON.TODD@' })
    assert.equal(meta(notActive).total, 0)

    // Page links keep the route, the status and the search.
    const searchedFirst = await list({ status: 'active', search: 'editor' })
    assert.equal(
      meta(searchedFirst).nextPageUrl,
      `/api/v1/companies/${companyId}/members?status=active&search=editor&page=2`
    )

    // A search narrows the list before its page is chosen, so page 2 of ten clamps to page 1.
    const clamped = await list({ status: 'active', search: 'editor 1', page: '2' })
    assert.equal(meta(clamped).currentPage, 1)
    assert.lengthOf(clamped.body().data, 10)

    // An underscore in an address is matched as itself, not as any one character.
    const underscoreId = await createIdentity('jean_grey@xavier.example', { name: 'Jean Grey' })
    await MembershipFactory.merge({
      scopeId: companyId,
      userId: underscoreId,
      role: 'viewer',
    }).create()
    for (const [wildcard, matches] of [
      ['%', []],
      ['_', [underscoreId]],
      ['\\', []],
    ] as const) {
      const literal = await list({ status: 'active', search: wildcard })
      literal.assertStatus(200)
      assert.deepEqual(ids(literal.body().data), [...matches], `${wildcard} matches only itself`)
      const suspendedLiteral = await list({ status: 'suspended', search: wildcard })
      assert.lengthOf(suspendedLiteral.body().data, 0)
    }
  })

  test('searches and orders names without regard to case', async ({ client, assert }) => {
    const { list } = await seedLargeCompany(client)
    const viewerIds: Record<string, string> = {}
    for (const [email, name] of [
      ['diana.prince@wayne.example', 'Diana Prince'],
      ['barry.allen@wayne.example', 'barry Allen'],
      ['zod@wayne.example', 'Zod'],
    ]) {
      viewerIds[name] = await createIdentity(email, { name })
      await MembershipFactory.merge({
        scopeId: companyId,
        userId: viewerIds[name],
        role: 'viewer',
      }).create()
    }

    const found = await list({ status: 'active', search: 'DIANA' })
    found.assertStatus(200)
    assert.deepEqual(ids(found.body().data), [viewerIds['Diana Prince']])

    const secondPage = await list({ status: 'active', page: '2' })
    secondPage.assertStatus(200)
    assert.deepEqual(
      secondPage
        .body()
        .data.filter((member) => member.role === 'viewer')
        .map((member) => member.name),
      ['barry Allen', 'Diana Prince', 'Zod']
    )
  })

  test('searches control characters as spaces', async ({ client, assert }) => {
    const { list } = await seedLargeCompany(client)
    const tabbed = await list({ status: 'active', search: 'Editor\t01' })
    tabbed.assertStatus(200)
    assert.deepEqual(
      tabbed.body().data.map((member) => member.name),
      ['Editor 01']
    )
    // A NUL alone is no search at all, not a pattern SQLite would cut short.
    const nul = await list({ status: 'active', search: '\u0000' })
    nul.assertStatus(200)
    assert.equal(meta(nul).total, 30)
  })

  test('refuses a missing or unknown status, a page below one and an overlong search before reading', async ({
    client,
  }) => {
    const { list } = await seedLargeCompany(client)
    const queries: Array<Record<string, string>> = [
      {},
      { status: 'inactive' },
      { status: 'active', page: '0' },
      { status: 'active', page: '1.5' },
      { status: 'active', search: 'x'.repeat(201) },
    ]
    for (const query of queries) {
      const refused = await list(query)
      refused.assertStatus(422)
    }
  })
})
