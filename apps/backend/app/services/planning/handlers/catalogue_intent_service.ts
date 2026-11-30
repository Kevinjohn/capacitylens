import { inject } from '@adonisjs/core'
import { isAllocationAttributionAllowed } from '@capacitylens/shared/lib/integrity'
import Allocation from '#models/allocation'
import { createServerRevision } from '#services/planning/server_timestamp'
import { requireExistingRow } from '#services/planning/writer'
import { EntityWriteService } from '#services/planning/entity_write_service'
import { PlanningWriterService } from '#services/planning/planning_writer_service'
import { RestorationService } from '#services/planning/restoration_service'
import type {
  IntentOf,
  PlanningIntentOptions,
  PlanningIntentOutcome,
} from '#services/planning/handlers/planning_intent_handler'

/** Catalogue intents (clients, projects, phases, activities, disciplines) applied to the change set. */
@inject()
export class CatalogueIntentService {
  #entityWrites: EntityWriteService
  #writer: PlanningWriterService
  #restoration: RestorationService

  constructor(
    entityWrites: EntityWriteService,
    writer: PlanningWriterService,
    restoration: RestorationService
  ) {
    this.#entityWrites = entityWrites
    this.#writer = writer
    this.#restoration = restoration
  }

  /**
   * Creates or updates one catalogue row. An activity whose kind no longer allows project
   * attribution detaches every allocation that named a project through it.
   */
  async save(
    intent: IntentOf<'catalogue.create' | 'catalogue.update'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    const { entity } = intent
    await this.#entityWrites.writeEntity({
      ...options,
      table: entity.entity,
      id: entity.id,
      fields: 'fields' in entity ? entity.fields : entity.changes,
      mode: intent.operation === 'catalogue.create' ? 'create' : 'update',
    })
    if (entity.entity !== 'activities' || intent.operation !== 'catalogue.update') return {}
    const { changes } = options
    const activity = requireExistingRow(changes.data, 'activities', entity.id)
    if (isAllocationAttributionAllowed(activity.kind)) return {}
    for (const allocation of changes.data.allocations) {
      if (allocation.activityId !== entity.id || allocation.projectId === null) continue
      const updatedAt = createServerRevision(allocation.updatedAt, Date.now())
      // A builder update skips column prepare, so updatedAt goes in as its stored ISO string.
      await Allocation.query({ client: changes.trx })
        .withScopes((scopes) => scopes.forCompany(changes.companyId))
        .where('id', allocation.id)
        .update({ projectId: null, updatedAt })
      changes.update('allocations', allocation, { projectId: null, updatedAt })
    }
    return {}
  }

  async transition(
    intent: IntentOf<'catalogue.archive' | 'catalogue.restore'>,
    { changes }: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    await this.#writer.transitionLifecycle(
      changes,
      intent.entity.entity,
      intent.entity.id,
      intent.operation === 'catalogue.archive' ? 'archive' : 'restore'
    )
    return {}
  }

  async delete(
    intent: IntentOf<'catalogue.delete'>,
    { changes }: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    const groupId = await this.#restoration.deleteRows(changes, intent.entity.entity, [
      intent.entity.id,
    ])
    return { restoration: { consumedGroupId: null, replacementGroupId: groupId } }
  }
}
