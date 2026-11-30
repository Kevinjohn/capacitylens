import factory from '@adonisjs/lucid/factories'
import CompanySetting from '#models/company_setting'

/** A company setting: merge `companyId`, `key` and its JSON-encoded `value`. */
export const CompanySettingFactory = factory
  .define(CompanySetting, ({ faker }) => ({
    id: faker.string.uuid(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }))
  .build()
