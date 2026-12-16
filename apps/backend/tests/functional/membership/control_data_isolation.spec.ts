import { MemberResourceFactory } from '#database/factories/member_resource_factory'
import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import db from '@adonisjs/lucid/services/db'
import { seed } from '@capacitylens/shared/data/seed'
import { seedDataOwner, signedInAs } from '#tests/helpers/authenticated_data_fixture'
import { UserFactory } from '#database/factories/user_factory'
import { DateTime } from 'luxon'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'

test.group('membership control-data isolation', (group) => {
  group.setup(() => freshDatabase())

  test('keeps representative admission and membership controls out of export', async ({
    client,
    assert,
  }) => {
    const owner = await seedDataOwner(true)
    const stamp = '2026-10-15T00:00:00.000Z'
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    await db.from('account_invitations').where('email', 'diana.prince@wayne.example').delete()
    await db.from('account_member_resources').where('id', 'link-control-isolation').delete()
    await db.from('memberships').where('user_id', 'u-control-isolation').delete()
    await db.from('users').where('id', 'u-control-isolation').delete()
    const resource = seed().resources.find((row) => row.id === 'r-tyler')!
    await db.transaction((trx) =>
      UserFactory.client(trx)
        .merge({
          id: 'u-control-isolation',
          email: 'clark.kent@wayne.example',
          displayName: null,
          emailVerifiedAt: DateTime.fromISO(stamp),
        })
        .create()
    )
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: 'u-control-isolation',
      role: 'viewer',
      createdAt: stamp,
      updatedAt: stamp,
    }).create()
    await MemberResourceFactory.merge({
      id: 'link-control-isolation',
      companyId: 'a-studio',
      userId: 'u-control-isolation',
      resourceId: resource.id,
      revision: stamp,
      createdAt: stamp,
      updatedAt: stamp,
    }).create()
    await db.table('account_invitations').insert({
      email: 'diana.prince@wayne.example',
      role: 'viewer',
      token_hash: 'secret-control-token-hash',
      expires_at: expiresAt,
      created_at: stamp,
      updated_at: stamp,
    })
    // Invitation evidence is written directly: this installation's admission config refuses it
    // through admission.operator, and the test needs it present to prove export leaves it out.
    await db.table('account_admissions').insert({
      user_id: 'u-control-isolation',
      invited_email: 'clark.kent@wayne.example',
      invited_role: 'viewer',
      invitation_source: 'operator',
      invitation_recorded_at: stamp,
      created_at: stamp,
      updated_at: stamp,
    })
    await admission.operator.approve({ email: 'clark.kent@wayne.example' })
    await db.table('password_reset_tokens').insert({
      tokenable_id: 'u-control-isolation',
      email: 'clark.kent@wayne.example',
      hash: 'secret-reset-token-hash',
      expires_at: expiresAt,
      created_at: stamp,
    })

    const exported = await signedInAs(
      client.visit('api.company_export.show', { companyId: 'a-studio' }),
      owner
    ).send()
    exported.assertStatus(200)
    const exportedBody = (JSON.parse(exported.text()) as { data: Record<string, unknown> }).data
    for (const property of [
      'memberships',
      'accountMemberResources',
      'accountInvitations',
      'accountAdmissions',
      'passwordResetTokens',
    ])
      assert.notProperty(exportedBody, property)
    const serialized = JSON.stringify(exportedBody)
    for (const secret of [
      'u-control-isolation',
      'clark.kent@wayne.example',
      'diana.prince@wayne.example',
      'secret-control-token-hash',
      'secret-reset-token-hash',
    ])
      assert.notInclude(serialized, secret)
  })
})
