import factory from '@adonisjs/lucid/factories'
import AccountMemberResource from '#models/account_member_resource'

/** A member's link to the person they are: merge `companyId`, `userId` and `resourceId`. */
export const MemberResourceFactory = factory
  .define(AccountMemberResource, ({ faker }) => ({
    id: faker.string.uuid(),
    revision: faker.string.uuid(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }))
  .build()
