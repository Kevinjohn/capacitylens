import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { MemberDirectoryService } from '#services/membership/member_directory_service'
import { resetState } from '#tests/helpers/state_fixture'
import {
  createFixtureCompanyForOwner,
  withSessionCookie,
} from '#tests/helpers/authenticated_data_fixture'
import { createIdentity, signUpAndIn } from '#tests/helpers/identities'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { DateTime } from 'luxon'
import { MembershipFactory } from '#database/factories/membership_factory'
import { password, userIdByEmail } from '#tests/helpers/membership/members'

test.group('member directory malformed storage', (group) => {
  const directoryCompanyId = 'member-directory-storage'
  const ownerEmail = 'bruce.wayne@wayne.example'
  const memberEmail = 'clark.kent@wayne.example'
  const directoryStamp = '2026-10-20T12:00:00.000Z'

  interface CorruptionCase {
    label: string
    invalidValue: string
    checkMessage: string
    column: 'role' | 'status'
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
    {
      label: 'membership status',
      invalidValue: 'invalid-status-sentinel',
      checkMessage: 'Membership has an invalid status.',
      column: 'status',
      validValue: 'active',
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

  async function memberDirectoryFixture(client: Parameters<typeof signUpAndIn>[0]) {
    const owner = await signUpAndIn(client, { email: ownerEmail, password, name: 'Bruce Wayne' })
    owner.assertStatus(200)
    const ownerCookie = owner.cookie('adonis-session')?.value as string | undefined
    if (!ownerCookie) throw new Error('Owner sign-in did not create a session cookie.')
    const ownerId = await userIdByEmail(ownerEmail)
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', directoryCompanyId)
    const memberId = await createIdentity(memberEmail, { name: 'Clark Kent', password })
    await db.transaction(async (trx) => {
      await MembershipFactory.client(trx)
        .merge({
          scopeId: directoryCompanyId,
          userId: memberId,
          role: 'editor',
          createdAt: DateTime.fromISO(directoryStamp),
          updatedAt: DateTime.fromISO(directoryStamp),
        })
        .create()
    })
    const contextResponse = await withSessionCookie(
      client.visit('api.masquerade.show'),
      ownerCookie
    ).send()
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
    return { ownerCookie, ownerId, memberId, masqueradeToken }
  }

  interface OwnerGetInput {
    client: Parameters<typeof signUpAndIn>[0]
    ownerCookie: string
    masqueradeToken: string
  }

  function ownerGet({ client, ownerCookie, masqueradeToken }: OwnerGetInput) {
    return client
      .visit('api.members.index', { companyId: directoryCompanyId })
      .setup((prepared) => {
        prepared.withCookie('adonis-session', ownerCookie)
      })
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
    const { ownerCookie, ownerId, memberId, masqueradeToken } = await memberDirectoryFixture(client)
    const baseline = await ownerGet({ client, ownerCookie, masqueradeToken }).send()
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

    const memberDirectory = await app.container.make(MemberDirectoryService)
    for (const corruption of corruptions) {
      await writeCorruption(corruption, memberId)
      const beforeRead = await readProductState()
      await assert.rejects(
        () =>
          db.transaction((trx) =>
            memberDirectory.read(trx, directoryCompanyId, { actorId: ownerId, role: 'owner' })
          ),
        Error,
        new RegExp('^' + corruption.checkMessage.replace('.', '\\.') + '$'),
        `${corruption.label} must reach its own service check`
      )
      const failed = await ownerGet({ client, ownerCookie, masqueradeToken }).send()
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
      const restored = await ownerGet({ client, ownerCookie, masqueradeToken }).send()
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
    const { ownerCookie, ownerId, masqueradeToken } = await memberDirectoryFixture(client)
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
          status: 'foreign-invalid-status-sentinel',
          createdAt: DateTime.fromISO(directoryStamp),
          updatedAt: DateTime.fromISO(directoryStamp),
        })
        .create()
    })

    const isolated = await ownerGet({ client, ownerCookie, masqueradeToken }).send()
    isolated.assertStatus(200)
    assert.notInclude(JSON.stringify((isolated.body() as { data: unknown }).data), foreignMemberId)
    assert.notInclude(
      JSON.stringify((isolated.body() as { data: unknown }).data),
      'foreign-invalid-role-sentinel'
    )
    assert.notInclude(
      JSON.stringify((isolated.body() as { data: unknown }).data),
      'foreign-invalid-status-sentinel'
    )
  })
})
