import factory from '@adonisjs/lucid/factories'
import DeletedBatch from '#models/deleted_batch'
import { DateTime } from 'luxon'

/** An unconsumed restoration group: merge `companyId`, `actorId`, `accountSessionId` and `mutationId`. */
export const DeletedBatchFactory = factory
  .define(DeletedBatch, ({ faker }) => ({
    id: faker.string.uuid(),
    consumedAt: null,
    createdAt: DateTime.now(),
  }))
  .build()
