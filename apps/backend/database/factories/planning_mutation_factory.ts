import factory from '@adonisjs/lucid/factories'
import PlanningMutation from '#models/planning_mutation'

/** A committed mutation's marker with no restoration group: merge `companyId`, `actorId` and `revision`. */
export const PlanningMutationFactory = factory
  .define(PlanningMutation, ({ faker }) => ({
    mutationId: faker.string.uuid(),
    restorationGroupId: null,
    originSessionId: null,
    createdAt: new Date().toISOString(),
  }))
  .build()
