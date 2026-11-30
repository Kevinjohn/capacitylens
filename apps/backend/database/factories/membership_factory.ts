import factory from '@adonisjs/lucid/factories'
import Membership from '#models/membership'

/** An active Owner membership: merge `userId`, `scopeId` and any other role or status. */
export const MembershipFactory = factory
  .define(Membership, () => ({
    role: 'owner',
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }))
  .build()
