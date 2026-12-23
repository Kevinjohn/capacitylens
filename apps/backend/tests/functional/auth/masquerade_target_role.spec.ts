import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'
import type { Role } from '@capacitylens/shared/account/types'
import { MembershipFactory } from '#database/factories/membership_factory'
import { UserFactory } from '#database/factories/user_factory'
import { AuthorizationService } from '#services/auth/authorization_service'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'

type Standing = { role: Role; status?: 'active' | 'suspended' } | null

const companyId = 'a-studio'

test.group('masquerade target role', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(() => resetState('single'))

  /** An actor and a target with the given standing in the company; null is no membership there. */
  async function pairWith(actor: Standing, target: Standing) {
    const [actorUser, targetUser] = await db.transaction((trx) =>
      UserFactory.client(trx).createMany(2)
    )
    if (!actorUser || !targetUser) throw new Error('The users were not created.')
    for (const [user, standing] of [
      [actorUser, actor],
      [targetUser, target],
    ] as const) {
      if (standing) {
        await MembershipFactory.merge({ scopeId: companyId, userId: user.id, ...standing }).create()
      }
    }
    return { actorId: actorUser.id, targetId: targetUser.id }
  }

  const cases: ReadonlyArray<[label: string, actor: Standing, target: Standing, Role | null]> = [
    ['an Owner viewing as an Editor', { role: 'owner' }, { role: 'editor' }, 'editor'],
    ['an Admin viewing as an equal', { role: 'admin' }, { role: 'admin' }, 'admin'],
    ['a target who ranks above the actor', { role: 'admin' }, { role: 'owner' }, null],
    ['an actor whose role may not masquerade', { role: 'editor' }, { role: 'viewer' }, null],
    [
      'a target whose membership is suspended',
      { role: 'owner' },
      { role: 'editor', status: 'suspended' },
      null,
    ],
    [
      'an actor whose membership is suspended',
      { role: 'owner', status: 'suspended' },
      { role: 'editor' },
      null,
    ],
    ['an actor who is no longer a member', null, { role: 'editor' }, null],
    ['a target who is not a member', { role: 'owner' }, null, null],
  ]

  for (const [label, actor, target, expected] of cases) {
    test(`answers ${expected ?? 'null'} for ${label}`, async ({ assert }) => {
      const pair = await pairWith(actor, target)
      const authorization = await app.container.make(AuthorizationService)
      assert.equal(
        await authorization.getMasqueradeTargetRole(pair, companyId, undefined),
        expected
      )
    })
  }

  test("reads both roles through the caller's transaction", async ({ assert }) => {
    const pair = await pairWith({ role: 'owner' }, { role: 'viewer' })
    const authorization = await app.container.make(AuthorizationService)
    for (const [userId, change, expected] of [
      [pair.targetId, { role: 'editor' }, 'editor'],
      [pair.actorId, { status: 'suspended' }, null],
    ] as const) {
      const trx = await db.transaction()
      try {
        await trx.from('memberships').where({ scope_id: companyId, user_id: userId }).update(change)
        assert.equal(await authorization.getMasqueradeTargetRole(pair, companyId, trx), expected)
      } finally {
        await trx.rollback()
      }
    }
  })
})
