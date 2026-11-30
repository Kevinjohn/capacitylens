import factory from '@adonisjs/lucid/factories'
import Phase from '#models/phase'

/** Phases rows are company-scoped: merge `companyId` and the parent ids the test needs. */
export const PhaseFactory = factory
  .define(Phase, ({ faker }) => ({
    id: faker.string.uuid(),
    name: faker.word.words(2),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }))
  .build()
