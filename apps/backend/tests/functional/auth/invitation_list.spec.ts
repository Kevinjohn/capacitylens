import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import limiter from '@adonisjs/limiter/services/main'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import User from '#models/user'
import { MembershipFactory } from '#database/factories/membership_factory'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'
import { createFixtureCompanyForOwner, signedInAs } from '#tests/helpers/authenticated_data_fixture'
import { captureMail, clearIdentities, createIdentity } from '#tests/helpers/identities'

test.group('GET /api/v1/companies/:companyId/invitations', (group) => {
  const companyId = 'a-studio'

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  // One Admin, twenty-seven Editors and one Viewer invited, so the open invitations span two pages.
  async function seedInvitations(client: ApiClient) {
    using mail = captureMail()
    const ownerId = await createIdentity('bruce.wayne@wayne.example', { name: 'Bruce Wayne' })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
    const send = async (email: string, role: 'admin' | 'editor' | 'viewer') => {
      // The Kit limits how many invitations one sender sends an hour.
      await limiter.clear()
      await accountKit.invitations.send({ actorId: ownerId, email, role, scope: companyId })
    }
    await send('alfred.pennyworth@wayne.example', 'viewer')
    const editors: string[] = []
    for (let index = 27; index >= 1; index--) {
      const email = `editor.${String(index).padStart(2, '0')}@wayne.example`
      await send(email, 'editor')
      editors.unshift(email)
    }
    await send('zatanna.zatara@wayne.example', 'admin')
    if (mail.count('zatanna.zatara@wayne.example') !== 1) throw new Error('No invitation was sent.')
    const owner = await User.findOrFail(ownerId)
    // Untyped, so the refusal test can send query strings the route's own type would reject.
    const list = (query: Record<string, string> = {}, reader: User = owner) =>
      signedInAs(
        client.visit('api.invitations.index', { companyId }).qs(query as never),
        reader
      ).send()
    return { editors, list }
  }

  const emails = (rows: Array<{ preauthEmail: string }>) => rows.map((row) => row.preauthEmail)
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

  test('lets an Owner and an Admin read, and refuses an Editor and a Viewer', async ({
    client,
  }) => {
    const { list } = await seedInvitations(client)
    for (const [email, role, status] of [
      ['diana.prince@wayne.example', 'admin', 200],
      ['clark.kent@wayne.example', 'editor', 403],
      ['barbara.gordon@wayne.example', 'viewer', 403],
    ] as const) {
      const userId = await createIdentity(email)
      await MembershipFactory.merge({ scopeId: companyId, userId, role }).create()
      const response = await list({}, await User.findOrFail(userId))
      response.assertStatus(status)
    }
  })

  test('lists 25 a page by role, then email, and clamps a page past the end', async ({
    client,
    assert,
  }) => {
    const { editors, list } = await seedInvitations(client)

    const first = await list()
    first.assertStatus(200)
    assert.deepEqual(emails(first.body().data), [
      'zatanna.zatara@wayne.example',
      ...editors.slice(0, 24),
    ])
    assert.deepInclude(meta(first), {
      total: 29,
      perPage: 25,
      currentPage: 1,
      lastPage: 2,
      nextPageUrl: `/api/v1/companies/${companyId}/invitations?page=2`,
      previousPageUrl: null,
    })

    const second = await list({ page: '2' })
    second.assertStatus(200)
    assert.deepEqual(emails(second.body().data), [
      ...editors.slice(24),
      'alfred.pennyworth@wayne.example',
    ])
    assert.deepInclude(second.body().data[0], { role: 'editor' })

    const pastEnd = await list({ page: '9' })
    pastEnd.assertStatus(200)
    assert.equal(meta(pastEnd).currentPage, 2)
    assert.deepEqual(pastEnd.body().data, second.body().data)
  })

  test('searches emails without case and treats control characters as spaces', async ({
    client,
    assert,
  }) => {
    const { editors, list } = await seedInvitations(client)

    const found = await list({ search: '  EDITOR.1' })
    found.assertStatus(200)
    assert.deepEqual(emails(found.body().data), editors.slice(9, 19))
    assert.deepInclude(meta(found), { total: 10, currentPage: 1, lastPage: 1 })

    // Page links keep the search.
    const searched = await list({ search: 'editor' })
    assert.equal(
      meta(searched).nextPageUrl,
      `/api/v1/companies/${companyId}/invitations?search=editor&page=2`
    )

    // A search narrows the list before its page is chosen, so page 2 of ten clamps to page 1.
    const clamped = await list({ search: 'editor.1', page: '2' })
    assert.equal(meta(clamped).currentPage, 1)
    assert.lengthOf(clamped.body().data, 10)

    // A tab pasted with the text is searched as a space, not refused.
    const tabbed = await list({ search: 'zatanna\tzatara' })
    tabbed.assertStatus(200)
    assert.equal(meta(tabbed).total, 0)
    const trailingTab = await list({ search: 'editor.01\t' })
    trailingTab.assertStatus(200)
    assert.deepEqual(emails(trailingTab.body().data), ['editor.01@wayne.example'])
    // A NUL alone is no search at all.
    const nul = await list({ search: '\u0000' })
    nul.assertStatus(200)
    assert.equal(meta(nul).total, 29)

    const none = await list({ search: 'lex.luthor' })
    none.assertStatus(200)
    assert.deepInclude(meta(none), { total: 0, currentPage: 1, lastPage: 1 })
    assert.deepEqual(none.body().data, [])
  })

  test('refuses a page below one and an overlong search before reading', async ({ client }) => {
    const { list } = await seedInvitations(client)
    const queries: Array<Record<string, string>> = [
      { page: '0' },
      { page: '1.5' },
      { search: 'x'.repeat(201) },
    ]
    for (const query of queries) {
      const refused = await list(query)
      refused.assertStatus(422)
    }
  })
})
