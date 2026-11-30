import factory from '@adonisjs/lucid/factories'
import Membership from '#models/membership'
import { DateTime } from 'luxon'

/** An active Owner membership: merge `userId`, `scopeId` and any other role or status. */
export const MembershipFactory = factory
  .define(Membership, () => ({
    role: 'owner',
    status: 'active',
    createdAt: DateTime.now(),
    updatedAt: DateTime.now(),
  }))
  .build()
