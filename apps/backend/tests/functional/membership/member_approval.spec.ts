import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import db from '@adonisjs/lucid/services/db'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'
import { signedInAs, createFixtureCompanyForOwner } from '#tests/helpers/authenticated_data_fixture'
import { createUser } from '#tests/helpers/identities'
import { password } from '#tests/helpers/membership/members'
import type User from '#models/user'

test.group('members whose approval is not granted', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await db.from('account_admissions').delete()
    await db.from('account_invitations').delete()
    await db.from('adonis_sessions').delete()
    await db.from('memberships').delete()
    await db.from('users').delete()
  })

  /**
   * An Owner of `a-studio`, an active Editor and a suspended Editor. Both Editors' approvals are
   * revoked by the operator and the row is retained.
   */
  async function withdrawnApprovalFixture() {
    const owner = await createUser({
      email: 'bruce.wayne@wayne.example',
      password,
      name: 'Bruce Wayne',
    })
    await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises', 'a-studio')
    const clark = await createUser({
      email: 'clark.kent@wayne.example',
      password,
      name: 'Clark Kent',
    })
    const diana = await createUser({
      email: 'diana.prince@wayne.example',
      password,
      name: 'Diana Prince',
    })
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: clark.id,
      role: 'editor',
    }).create()
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: diana.id,
      role: 'editor',
    }).create()
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: diana.id })
      .update({ status: 'suspended' })
    for (const user of [clark, diana]) await admission.operator.revoke({ email: user.email })
    return { owner, clarkId: clark.id, dianaId: diana.id }
  }

  async function readDirectory(client: ApiClient, owner: User) {
    const members = []
    for (const status of ['active', 'suspended'] as const) {
      const response = await signedInAs(
        client.visit('api.members.index', { companyId: 'a-studio' }).qs({ status }),
        owner
      ).send()
      response.assertStatus(200)
      members.push(...response.body().data)
    }
    return new Map(members.map((member) => [member.userId, member]))
  }

  test('the directory reports needsApproval for a revoked member, active or suspended', async ({
    client,
    assert,
  }) => {
    const { owner, clarkId, dianaId } = await withdrawnApprovalFixture()
    const members = await readDirectory(client, owner)
    assert.deepInclude(members.get(clarkId), { status: 'active', needsApproval: true })
    assert.deepInclude(members.get(dianaId), { status: 'suspended', needsApproval: true })
    assert.deepInclude(members.get(owner.id), { status: 'active', needsApproval: false })
  })

  test('approving a suspended member whose approval was withdrawn leaves them suspended', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { owner, clarkId, dianaId } = await withdrawnApprovalFixture()
    const approved = await signedInAs(
      client.visit('api.admission_decisions.store', { userId: dianaId }),
      owner
    )
      .json({ decision: 'approve' })
      .send()
    approved.assertStatus(200)
    await dbAssert.assertHas('account_admissions', {
      user_id: dianaId,
      approval_status: 'approved',
    })
    await dbAssert.assertHas('memberships', {
      scope_id: 'a-studio',
      user_id: dianaId,
      status: 'suspended',
    })
    const members = await readDirectory(client, owner)
    assert.deepInclude(members.get(dianaId), { status: 'suspended', needsApproval: false })
    // Approving one member leaves the other's withdrawn approval in place.
    assert.deepInclude(members.get(clarkId), { status: 'active', needsApproval: true })
  })

  test('the directory flags a member still waiting for approval or declined, until approved', async ({
    client,
    assert,
  }) => {
    // An invitee whose inviter lost the right to invite before acceptance joins still waiting.
    const { owner, clarkId, dianaId } = await withdrawnApprovalFixture()
    // Neither state has a package transition from a revoked row: no decision returns to pending,
    // and only a pending request can be rejected. Both are written directly.
    await db.from('account_admissions').where('user_id', clarkId).update({
      approval_status: null,
      approval_decided_at: null,
      approval_actor_id: null,
      approval_actor_kind: null,
    })
    await db
      .from('account_admissions')
      .where('user_id', dianaId)
      .update({ approval_status: 'rejected' })
    await db
      .from('memberships')
      .where({ scope_id: 'a-studio', user_id: dianaId })
      .update({ status: 'active' })
    const blocked = await readDirectory(client, owner)
    assert.deepInclude(blocked.get(clarkId), { status: 'active', needsApproval: true })
    assert.deepInclude(blocked.get(dianaId), { status: 'active', needsApproval: true })
    const approved = await signedInAs(
      client.visit('api.admission_decisions.store', { userId: clarkId }),
      owner
    )
      .json({ decision: 'approve' })
      .send()
    approved.assertStatus(200)
    const members = await readDirectory(client, owner)
    assert.deepInclude(members.get(clarkId), { status: 'active', needsApproval: false })
    assert.deepInclude(members.get(dianaId), { status: 'active', needsApproval: true })
  })
})
