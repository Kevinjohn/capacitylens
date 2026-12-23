import { inject } from '@adonisjs/core'
import type { AppData } from '@capacitylens/shared/types/entities'
import { hasHourlyLoad } from '@capacitylens/shared/types/entities'
import { reconcileReassignedHours } from '@capacitylens/shared/domain/placement'
import {
  normalizeCompanyWorkingDays,
  resolveEffectiveWorkingWeek,
} from '@capacitylens/shared/lib/workingWeek'
import { requireExistingRow } from '#services/planning/writer'
import { EntityWriteService } from '#services/planning/entity_write_service'
import { PlanningWriterService } from '#services/planning/planning_writer_service'
import { buildAllocationOccurrences } from '#services/planning/repeat_occurrences'
import type {
  IntentOf,
  PlanningIntentOptions,
  PlanningIntentOutcome,
} from '#services/planning/handlers/planning_intent_handler'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'

/** The occurrence and every later one in its repeat series, read from the server's snapshot. */
function resolveSeriesFrom(data: AppData, id: string): string[] {
  const target = requireExistingRow(data, 'allocations', id)
  const { seriesId, startDate } = target
  if (!seriesId) {
    throw new ValidationRefusalException('This allocation is not part of a repeat series.')
  }
  return [
    target.id,
    ...data.allocations
      .filter(
        (row) => row.id !== target.id && row.seriesId === seriesId && row.startDate >= startDate
      )
      .map((row) => row.id),
  ]
}

/** Allocation intents applied to the caller's change set. */
@inject()
export class AllocationIntentService {
  #entityWrites: EntityWriteService
  #writer: PlanningWriterService

  constructor(entityWrites: EntityWriteService, writer: PlanningWriterService) {
    this.#entityWrites = entityWrites
    this.#writer = writer
  }

  async create(
    intent: IntentOf<'allocation.create'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    await this.#entityWrites.writeEntity({
      ...options,
      table: 'allocations',
      id: intent.allocation.id,
      fields: intent.allocation,
      mode: 'create',
    })
    return {}
  }

  /**
   * Puts deleted bookings back under their own ids. They are not new placements, so they may start
   * where they stood, such as on a non-working day; every other booking rule applies.
   */
  async restore(
    intent: IntentOf<'allocation.restoreGroup'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    for (const allocation of intent.allocations) {
      await this.#entityWrites.writeEntity({
        ...options,
        table: 'allocations',
        id: allocation.id,
        fields: allocation,
        mode: 'create',
        startUnchecked: true,
      })
    }
    return {}
  }

  /** Writes a repeat as one series. */
  async createGroup(
    intent: IntentOf<'allocation.createGroup'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    const { allocation, repeat } = intent
    const { data, companyId } = options.changes
    const occurrenceIds = await this.#entityWrites.writeRepeat({
      ...options,
      table: 'allocations',
      first: { ...allocation, seriesId: crypto.randomUUID() },
      occurrences: () => buildAllocationOccurrences(data, companyId, allocation, repeat),
      occurrenceIds: intent.occurrenceIds,
    })
    return { committed: { ...intent, occurrenceIds } }
  }

  /** Edits a stored allocation. It is not a new placement, so its start is not checked again. */
  async update(
    intent: IntentOf<'allocation.update'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    await this.#entityWrites.writeEntity({
      ...options,
      table: 'allocations',
      id: intent.id,
      fields: intent.changes,
      mode: 'update',
      startUnchecked: true,
    })
    return {}
  }

  /** Places an allocation on another resource, reconciling its hours with the target's week. */
  async reassign(
    intent: IntentOf<'allocation.reassign'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    const { id, resourceId, startDate, endDate } = intent
    const { data, companyId } = options.changes
    const existing = requireExistingRow(data, 'allocations', id)
    const target = requireExistingRow(data, 'resources', resourceId)
    const company = requireExistingRow(data, 'companies', companyId)
    const hoursPerDay = reconcileReassignedHours({
      current: existing.hoursPerDay,
      target,
      zeroLoadMode: !hasHourlyLoad(company.schedulingMode ?? 'hourly'),
      startDate,
      effectiveWeek: resolveEffectiveWorkingWeek(
        target,
        normalizeCompanyWorkingDays(company.workingDays, company.weekStartsOn === 0 ? 0 : 1)
      ),
    })
    await this.#entityWrites.writeEntity({
      ...options,
      table: 'allocations',
      id,
      fields: {
        resourceId,
        startDate,
        endDate,
        ...(hoursPerDay === existing.hoursPerDay ? {} : { hoursPerDay }),
      },
      mode: 'update',
    })
    return {}
  }

  /** Creates a dated copy of a stored allocation, outside any repeat series. */
  async duplicate(
    intent: IntentOf<'allocation.duplicate'>,
    options: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    const source = requireExistingRow(
      options.changes.data,
      'allocations',
      intent.sourceAllocationId
    )
    const { occurrence } = intent
    await this.#entityWrites.writeEntity({
      ...options,
      table: 'allocations',
      id: occurrence.id,
      fields: {
        resourceId: source.resourceId,
        activityId: source.activityId,
        projectId: source.projectId,
        startDate: occurrence.startDate,
        endDate: occurrence.endDate,
        hoursPerDay: source.hoursPerDay,
        status: source.status,
        note: source.note,
        task: source.task,
        ignoreWorkingDays: source.ignoreWorkingDays,
        seriesId: null,
      },
      mode: 'create',
    })
    return {}
  }

  /** Deletes one allocation, a listed group, or an occurrence and every later one in its series. */
  async delete(
    intent: IntentOf<'allocation.delete' | 'allocation.deleteGroup'>,
    { changes, expectedUpdatedAt }: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    const ids =
      intent.operation === 'allocation.deleteGroup'
        ? intent.ids
        : intent.scope === 'future'
          ? resolveSeriesFrom(changes.data, intent.id)
          : [intent.id]
    await this.#writer.deleteRows(
      changes,
      'allocations',
      ids,
      intent.expectedUpdatedAts ?? expectedUpdatedAt
    )
    return {}
  }
}
