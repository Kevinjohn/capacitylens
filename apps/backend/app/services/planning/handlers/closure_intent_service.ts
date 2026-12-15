import { inject } from '@adonisjs/core'
import { EntityWriteService } from '#services/planning/entity_write_service'
import { PlanningWriterService } from '#services/planning/planning_writer_service'
import type {
  IntentOf,
  PlanningIntentOptions,
  PlanningIntentOutcome,
} from '#services/planning/handlers/planning_intent_handler'

/** Company closure intents applied to the caller's change set. */
@inject()
export class ClosureIntentService {
  #entityWrites: EntityWriteService
  #writer: PlanningWriterService

  constructor(entityWrites: EntityWriteService, writer: PlanningWriterService) {
    this.#entityWrites = entityWrites
    this.#writer = writer
  }

  async save(
    intent: IntentOf<'closure.create' | 'closure.update'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    await this.#entityWrites.writeEntity({
      ...options,
      table: 'closures',
      id: intent.id,
      fields: intent.operation === 'closure.create' ? intent.fields : intent.changes,
      mode: intent.operation === 'closure.create' ? 'create' : 'update',
    })
    return {}
  }

  async delete(
    intent: IntentOf<'closure.delete'>,
    { changes, expectedUpdatedAt }: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    await this.#writer.deleteRows(changes, 'closures', [intent.id], expectedUpdatedAt)
    return {}
  }
}
