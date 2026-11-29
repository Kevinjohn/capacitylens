import { inject } from '@adonisjs/core'
import { EntityWriteService } from '#services/planning/entity_write_service'
import { RestorationService } from '#services/planning/restoration_service'
import type {
  IntentOf,
  PlanningIntentOptions,
  PlanningIntentOutcome,
} from '#services/planning/handlers/planning_intent_handler'

/** Company closure intents applied to the caller's change set. */
@inject()
export class ClosureIntentService {
  #entityWrites: EntityWriteService
  #restoration: RestorationService

  constructor(entityWrites: EntityWriteService, restoration: RestorationService) {
    this.#entityWrites = entityWrites
    this.#restoration = restoration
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
    { changes }: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    const groupId = await this.#restoration.deleteRows(changes, 'closures', [intent.id])
    return { restoration: { consumedGroupId: null, replacementGroupId: groupId } }
  }
}
