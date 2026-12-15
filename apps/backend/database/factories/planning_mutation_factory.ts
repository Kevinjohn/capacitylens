import factory from '@adonisjs/lucid/factories'
import PlanningMutation from '#models/planning_mutation'

/** A committed mutation's marker: merge `companyId`, `actorId` and `revision`. */
export const PlanningMutationFactory = factory
  .define(PlanningMutation, ({ faker }) => ({
    mutationId: faker.string.uuid(),
    createdAt: new Date().toISOString(),
  }))
  .build()
