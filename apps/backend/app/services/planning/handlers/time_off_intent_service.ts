import { inject } from '@adonisjs/core'
import { EntityWriteService } from '#services/planning/entity_write_service'
import { PlanningWriterService } from '#services/planning/planning_writer_service'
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
  #writer: PlanningWriterService

  constructor(entityWrites: EntityWriteService, writer: PlanningWriterService) {
    this.#entityWrites = entityWrites
    this.#writer = writer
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

  /** Puts deleted entries back under their own ids. */
  async restore(
    intent: IntentOf<'timeOff.restoreGroup'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    for (const timeOff of intent.timeOff) {
      await this.create({ operation: 'timeOff.create', timeOff }, options)
    }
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

  /** Writes a repeat. */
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
    { changes, expectedUpdatedAt }: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    const [ids, expected] =
      intent.operation === 'timeOff.delete'
        ? [[intent.id], expectedUpdatedAt]
        : [intent.ids, intent.expectedUpdatedAts ?? expectedUpdatedAt]
    await this.#writer.deleteRows(changes, 'timeOff', ids, expected)
    return {}
  }
}
