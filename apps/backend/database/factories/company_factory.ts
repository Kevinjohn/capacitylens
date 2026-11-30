import factory from '@adonisjs/lucid/factories'
import Company from '#models/company'

/** A company with the product defaults left null. */
export const CompanyFactory = factory
  .define(Company, ({ faker }) => ({
    id: faker.string.uuid(),
    name: faker.company.name(),
    color: '#4f46e5',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }))
  .build()
