import { inject } from '@adonisjs/core'
import { EntityWriteService } from '#services/planning/entity_write_service'
import { PlanningWriterService } from '#services/planning/planning_writer_service'
import type {
  IntentOf,
  PlanningIntentOptions,
  PlanningIntentOutcome,
} from '#services/planning/handlers/planning_intent_handler'

/** Resource intents applied to the caller's change set. */
@inject()
export class ResourceIntentService {
  #entityWrites: EntityWriteService
  #writer: PlanningWriterService

  constructor(entityWrites: EntityWriteService, writer: PlanningWriterService) {
    this.#entityWrites = entityWrites
    this.#writer = writer
  }

  async save(
    intent: IntentOf<'resource.create' | 'resource.update'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    await this.#entityWrites.writeEntity({
      ...options,
      table: 'resources',
      id: intent.id,
      fields: intent.operation === 'resource.create' ? intent.fields : intent.changes,
      mode: intent.operation === 'resource.create' ? 'create' : 'update',
    })
    return {}
  }

  async transition(
    intent: IntentOf<'resource.archive' | 'resource.restore'>,
    { changes, expectedUpdatedAt }: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    await this.#writer.transitionLifecycle(
      changes,
      'resources',
      intent.id,
      intent.operation === 'resource.archive' ? 'archive' : 'restore',
      expectedUpdatedAt
    )
    return {}
  }
}
