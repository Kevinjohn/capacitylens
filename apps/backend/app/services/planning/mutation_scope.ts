import type { MutationScope } from '#services/state_repository_service'
import type { PlanningIntent } from '#validators/planning/contracts'

/**
 * Longer id lists read the whole company: SQLite bounds the variables one statement may bind, and
 * a bulk change of this size reads most of the rows anyway.
 */
const SCOPED_ID_LIMIT = 500

function scope({
  allocationIds = [],
  resourceIds = [],
  timeOffIds = [],
}: Partial<MutationScope>): MutationScope | null {
  return allocationIds.length + resourceIds.length + timeOffIds.length > SCOPED_ID_LIMIT
    ? null
    : { allocationIds, resourceIds, timeOffIds }
}

/**
 * The rows a single-entity intent's rules, capacity advisory, receipt and audit read, or null for
 * an intent whose rules read across the company graph.
 *
 * Every catalogue row and closure is always read. An allocation intent also reads every allocation
 * and time off of the resource it books, which its start availability and capacity advisory use,
 * and the repeat series a "this and later" delete reaches. A time-off or closure intent reads no
 * other allocation or time-off row: none of its rules does.
 */
export function resolveMutationScope(intent: PlanningIntent): MutationScope | null {
  switch (intent.operation) {
    case 'allocation.create':
      return scope({
        allocationIds: [intent.allocation.id],
        resourceIds: [intent.allocation.resourceId],
      })
    case 'allocation.createGroup':
      return scope({
        allocationIds: [intent.allocation.id, ...(intent.occurrenceIds ?? [])],
        resourceIds: [intent.allocation.resourceId],
      })
    case 'allocation.restoreGroup':
      return scope({
        allocationIds: intent.allocations.map((row) => row.id),
        resourceIds: [...new Set(intent.allocations.map((row) => row.resourceId))],
      })
    case 'allocation.update':
      return scope({
        allocationIds: [intent.id],
        resourceIds: intent.changes.resourceId === undefined ? [] : [intent.changes.resourceId],
      })
    case 'allocation.reassign':
      return scope({ allocationIds: [intent.id], resourceIds: [intent.resourceId] })
    case 'allocation.duplicate':
      return scope({ allocationIds: [intent.sourceAllocationId, intent.occurrence.id] })
    case 'allocation.delete':
      return scope({ allocationIds: [intent.id] })
    case 'allocation.deleteGroup':
      return scope({ allocationIds: intent.ids })
    case 'timeOff.create':
      return scope({ timeOffIds: [intent.timeOff.id] })
    case 'timeOff.repeat':
      return scope({ timeOffIds: [intent.timeOff.id, ...(intent.occurrenceIds ?? [])] })
    case 'timeOff.restoreGroup':
      return scope({ timeOffIds: intent.timeOff.map((row) => row.id) })
    case 'timeOff.update':
    case 'timeOff.delete':
      return scope({ timeOffIds: [intent.id] })
    case 'timeOff.deleteGroup':
      return scope({ timeOffIds: intent.ids })
    case 'closure.create':
    case 'closure.update':
    case 'closure.delete':
      return scope({})
    // Catalogue and resource rules check dependents across the graph, and settings change what
    // every row means.
    case 'catalogue.create':
    case 'catalogue.update':
    case 'catalogue.archive':
    case 'catalogue.restore':
    case 'catalogue.delete':
    case 'resource.create':
    case 'resource.update':
    case 'resource.archive':
    case 'resource.restore':
    case 'settings.update':
      return null
  }
}
