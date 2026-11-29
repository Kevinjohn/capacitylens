import factory from '@adonisjs/lucid/factories'
import AccountMemberResource from '#models/account_member_resource'
import { DateTime } from 'luxon'

/** A member's link to the person they are: merge `companyId`, `userId` and `resourceId`. */
export const MemberResourceFactory = factory
  .define(AccountMemberResource, ({ faker }) => ({
    id: faker.string.uuid(),
    revision: faker.string.uuid(),
    createdAt: DateTime.now(),
    updatedAt: DateTime.now(),
  }))
  .build()
