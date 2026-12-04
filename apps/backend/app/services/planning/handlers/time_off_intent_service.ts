import { inject } from '@adonisjs/core'
import { EntityWriteService } from '#services/planning/entity_write_service'
import { RestorationService } from '#services/planning/restoration_service'
import { buildTimeOffOccurrences } from '#services/planning/repeat_occurrences'
import type {
  IntentOf,
  PlanningIntentOptions,
  PlanningIntentOutcome,
} from '#services/planning/handlers/planning_intent_handler'

/** Time-off intents applied to the caller's change set. */
@inject()
export class TimeOffIntentService {
  #entityWrites: EntityWriteService
  #restoration: RestorationService

  constructor(entityWrites: EntityWriteService, restoration: RestorationService) {
    this.#entityWrites = entityWrites
    this.#restoration = restoration
  }

  async create(
    intent: IntentOf<'timeOff.create'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    await this.#entityWrites.writeEntity({
      ...options,
      table: 'timeOff',
      id: intent.timeOff.id,
      fields: intent.timeOff,
      mode: 'create',
    })
    return {}
  }

  async update(
    intent: IntentOf<'timeOff.update'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    await this.#entityWrites.writeEntity({
      ...options,
      table: 'timeOff',
      id: intent.id,
      fields: intent.changes,
      mode: 'update',
    })
    return {}
  }

  /** Writes a repeat; a redo replays the ids minted when it was first committed. */
  async repeat(
    intent: IntentOf<'timeOff.repeat'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    const { timeOff, repeat } = intent
    const occurrenceIds = await this.#entityWrites.writeRepeat({
      ...options,
      table: 'timeOff',
      first: timeOff,
      occurrences: () => buildTimeOffOccurrences(timeOff, repeat),
      occurrenceIds: intent.occurrenceIds,
    })
    return { committed: { ...intent, occurrenceIds } }
  }

  async delete(
    intent: IntentOf<'timeOff.delete' | 'timeOff.deleteGroup'>,
    { changes }: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    const ids = intent.operation === 'timeOff.delete' ? [intent.id] : intent.ids
    const groupId = await this.#restoration.deleteRows(changes, 'timeOff', ids)
    return { restoration: { consumedGroupId: null, replacementGroupId: groupId } }
  }
}
