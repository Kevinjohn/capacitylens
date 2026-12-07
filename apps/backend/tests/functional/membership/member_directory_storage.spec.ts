import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import type User from '#models/user'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { MemberDirectoryService } from '#services/membership/member_directory_service'
import { resetState } from '#tests/helpers/state_fixture'
import { createFixtureCompanyForOwner } from '#tests/helpers/authenticated_data_fixture'
import { createIdentity, createUser } from '#tests/helpers/identities'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { MembershipFactory } from '#database/factories/membership_factory'
import { password } from '#tests/helpers/membership/members'

test.group('member directory malformed storage', (group) => {
  const directoryCompanyId = 'member-directory-storage'
  const ownerEmail = 'bruce.wayne@wayne.example'
  const memberEmail = 'clark.kent@wayne.example'
  const directoryStamp = '2026-10-20T12:00:00.000Z'

  interface CorruptionCase {
    label: string
    invalidValue: string
    checkMessage: string
    column: 'role'
    validValue: string
  }

  const corruptions: CorruptionCase[] = [
    {
      label: 'membership role',
      invalidValue: 'invalid-role-sentinel',
      checkMessage: 'Membership has an invalid role.',
      column: 'role',
      validValue: 'editor',
    },
  ]

  function readDirectoryMemberEntry(body: unknown, userId: string) {
    if (
      typeof body !== 'object' ||
      body === null ||
      Array.isArray(body) ||
      !('members' in body) ||
      !Array.isArray(body.members)
    ) {
      throw new Error('Member directory response is missing its member list.')
    }
    return body.members.find(
      (member: unknown): member is Record<string, unknown> =>
        typeof member === 'object' &&
        member !== null &&
        !Array.isArray(member) &&
        'userId' in member &&
        member.userId === userId
    )
  }

  async function memberDirectoryFixture(client: ApiClient) {
    const owner = await createUser({ email: ownerEmail, password, name: 'Bruce Wayne' })
    const ownerId = owner.id
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', directoryCompanyId)
    const memberId = await createIdentity(memberEmail, { name: 'Clark Kent', password })
    await db.transaction(async (trx) => {
      await MembershipFactory.client(trx)
        .merge({
          scopeId: directoryCompanyId,
          userId: memberId,
          role: 'editor',
          createdAt: directoryStamp,
          updatedAt: directoryStamp,
        })
        .create()
    })
    const contextResponse = await client
      .visit('api.masquerade.show')
      .loginAs(owner)
      .header('sec-fetch-site', 'same-origin')
      .send()
    contextResponse.assertStatus(200)
    const contextBody: unknown = contextResponse.body()!.data
    const masqueradeToken =
      typeof contextBody === 'object' &&
      contextBody !== null &&
      !Array.isArray(contextBody) &&
      'masqueradeToken' in contextBody
        ? contextBody.masqueradeToken
        : undefined
    if (typeof masqueradeToken !== 'string' || !masqueradeToken) {
      throw new Error('Owner masquerade context did not include a request token.')
    }
    return { owner, ownerId, memberId, masqueradeToken }
  }

  interface OwnerGetInput {
    client: ApiClient
    owner: User
    masqueradeToken: string
  }

  function ownerGet({ client, owner, masqueradeToken }: OwnerGetInput) {
    return client
      .visit('api.members.index', { companyId: directoryCompanyId })
      .loginAs(owner)
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', masqueradeToken)
  }

  async function writeCorruption(corruption: CorruptionCase, memberId: string) {
    await db.transaction(async (trx) => {
      await trx
        .from('memberships')
        .where({ scope_id: directoryCompanyId, user_id: memberId })
        .update({ [corruption.column]: corruption.invalidValue })
    })
  }

  async function readProductState() {
    return {
      memberships: await db.from('memberships').where('scope_id', directoryCompanyId).orderBy('id'),
      settings: await db
        .from('company_settings')
        .where('company_id', directoryCompanyId)
        .orderBy('key'),
      revision: await db
        .from('company_planning_revisions')
        .where('company_id', directoryCompanyId)
        .orderBy('company_id'),
      audit: await db.from('audit_entries').where('company_id', directoryCompanyId).orderBy('id'),
      receipts: await db
        .from('request_receipts')
        .where('scope_id', directoryCompanyId)
        .orderBy('id'),
    }
  }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await db.from('account_admissions').delete()
    await db.from('account_invitations').delete()
    await db.from('adonis_sessions').delete()
    await db.from('memberships').delete()
    await db.from('users').delete()
  })

  test('rejects corrupted company rows at the service and authenticated HTTP boundary', async ({
    client,
    assert,
  }) => {
    const { owner, ownerId, memberId, masqueradeToken } = await memberDirectoryFixture(client)
    const baseline = await ownerGet({ client, owner, masqueradeToken }).send()
    baseline.assertStatus(200)
    assert.deepInclude(
      readDirectoryMemberEntry((baseline.body() as { data: unknown }).data, memberId),
      {
        userId: memberId,
        role: 'editor',
        status: 'active',
        manage: true,
      }
    )

    // The memberships table refuses any status but active and suspended before a read sees it.
    await assert.rejects(
      () =>
        db
          .from('memberships')
          .where({ scope_id: directoryCompanyId, user_id: memberId })
          .update({ status: 'invalid-status-sentinel' }),
      /CHECK constraint failed/
    )

    const memberDirectory = await app.container.make(MemberDirectoryService)
    for (const corruption of corruptions) {
      await writeCorruption(corruption, memberId)
      const beforeRead = await readProductState()
      await assert.rejects(
        () =>
          db.transaction((trx) =>
            memberDirectory.read(trx, {
              companyId: directoryCompanyId,
              actor: { actorId: ownerId, role: 'owner' },
            })
          ),
        Error,
        new RegExp('^' + corruption.checkMessage.replace('.', '\\.') + '$'),
        `${corruption.label} must reach its own service check`
      )
      const failed = await ownerGet({ client, owner, masqueradeToken }).send()
      failed.assertStatus(500)
      // Outside production the 500 carries the service's own message, never the stored value.
      assert.notInclude(JSON.stringify(failed.body()), corruption.invalidValue)
      assert.deepEqual(
        await readProductState(),
        beforeRead,
        `${corruption.label} read must not repair or write product state`
      )

      await db.transaction(async (trx) => {
        await trx
          .from('memberships')
          .where({ scope_id: directoryCompanyId, user_id: memberId })
          .update({ [corruption.column]: corruption.validValue })
      })
      const restored = await ownerGet({ client, owner, masqueradeToken }).send()
      restored.assertStatus(200)
      assert.deepInclude(
        readDirectoryMemberEntry((restored.body() as { data: unknown }).data, memberId),
        {
          userId: memberId,
          role: 'editor',
          status: 'active',
          manage: true,
        }
      )
    }
  })

  test('ignores malformed rows from another company', async ({ client, assert }) => {
    const { owner, ownerId, masqueradeToken } = await memberDirectoryFixture(client)
    const otherCompanyId = 'member-directory-storage-other'
    await createFixtureCompanyForOwner(ownerId, 'Daily Planet', otherCompanyId)
    const foreignMemberId = await createIdentity('lex.luthor@dailyplanet.example', {
      name: 'Lex Luthor',
    })
    await db.transaction(async (trx) => {
      await MembershipFactory.client(trx)
        .merge({
          scopeId: otherCompanyId,
          userId: foreignMemberId,
          role: 'foreign-invalid-role-sentinel',
          status: 'active',
          createdAt: directoryStamp,
          updatedAt: directoryStamp,
        })
        .create()
    })

    const isolated = await ownerGet({ client, owner, masqueradeToken }).send()
    isolated.assertStatus(200)
    assert.notInclude(JSON.stringify((isolated.body() as { data: unknown }).data), foreignMemberId)
    assert.notInclude(
      JSON.stringify((isolated.body() as { data: unknown }).data),
      'foreign-invalid-role-sentinel'
    )
  })
})
