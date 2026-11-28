import type { PlanningIntent } from '@/api/planningContracts'
import type { PlanningPhase } from '@/data/planning/planningCacheTypes'
import type { Allocation, ID } from '@capacitylens/shared/types/entities'

type IntentFor<Operation extends PlanningIntent['operation']> = Extract<
  PlanningIntent,
  { operation: Operation }
>

/** An allocation as the schedule draws it: `isPending` marks a bar the write in flight changes. */
export type ScheduledAllocation = Allocation & { readonly isPending?: true }

function markPending(allocation: Allocation): ScheduledAllocation {
  return { ...allocation, isPending: true }
}

function markPendingWhere(
  allocations: readonly Allocation[],
  isAffected: (allocation: Allocation) => boolean
): ScheduledAllocation[] {
  return allocations.map((allocation) =>
    isAffected(allocation) ? markPending(allocation) : allocation
  )
}

/** The rows `allocation.delete` removes: the named one, and with `future` scope every later
 * occurrence of its series, as the server resolves them. */
function listDeletedIds(allocations: readonly Allocation[], id: ID, future: boolean): Set<ID> {
  const target = allocations.find((allocation) => allocation.id === id)
  if (!target) return new Set()
  if (!future || target.seriesId === null) return new Set([id])
  return new Set(
    allocations
      .filter((row) => row.seriesId === target.seriesId && row.startDate >= target.startDate)
      .map((row) => row.id)
  )
}

function buildUpdated(
  allocations: Allocation[],
  intent: IntentFor<'allocation.update'>
): ScheduledAllocation[] {
  const { changes } = intent
  return allocations.map((row) =>
    row.id === intent.id
      ? {
          ...markPending(row),
          ...(changes.resourceId == null ? {} : { resourceId: changes.resourceId }),
          ...(changes.startDate == null ? {} : { startDate: changes.startDate }),
          ...(changes.endDate == null ? {} : { endDate: changes.endDate }),
          // The browser sends real numbers; the wire type also admits the string form and null.
          ...(changes.hoursPerDay == null ? {} : { hoursPerDay: Number(changes.hoursPerDay) }),
        }
      : row
  )
}

function buildReassigned(
  allocations: Allocation[],
  intent: IntentFor<'allocation.reassign'>
): ScheduledAllocation[] {
  // The server decides the target's hours; the bar keeps its confirmed load until it answers.
  return allocations.map((row) =>
    row.id === intent.id
      ? {
          ...markPending(row),
          resourceId: intent.resourceId,
          startDate: intent.startDate,
          endDate: intent.endDate,
        }
      : row
  )
}

function buildCreated(
  allocations: Allocation[],
  intent: IntentFor<'allocation.create'>,
  companyId: ID
): ScheduledAllocation[] {
  const created = intent.allocation
  if (allocations.some((row) => row.id === created.id)) {
    return markPendingWhere(allocations, (row) => row.id === created.id)
  }
  return [
    ...allocations,
    {
      id: created.id,
      companyId,
      // A row the server has not written yet has no timestamps of its own.
      createdAt: '',
      updatedAt: '',
      resourceId: created.resourceId,
      activityId: created.activityId,
      projectId: created.projectId ?? null,
      seriesId: null,
      startDate: created.startDate,
      endDate: created.endDate,
      hoursPerDay: Number(created.hoursPerDay),
      status: created.status,
      note: created.note ?? null,
      task: created.task ?? null,
      ignoreWorkingDays:
        typeof created.ignoreWorkingDays === 'boolean' ? created.ignoreWorkingDays : null,
      isPending: true,
    },
  ]
}

function buildDeleted(
  allocations: Allocation[],
  intent: IntentFor<'allocation.delete'>
): ScheduledAllocation[] {
  const deleted = listDeletedIds(allocations, intent.id, intent.scope === 'future')
  return deleted.size === 0
    ? allocations
    : markPendingWhere(allocations, (row) => deleted.has(row.id))
}

/**
 * Draws the single planning write in flight over the confirmed allocations, so a drag, resize or
 * reassignment shows where it lands before the server answers. Pure: the confirmed rows are never
 * changed, and the projection is for drawing only; capacity, utilisation and conflicts stay
 * computed from the confirmed rows.
 *
 * Returns `allocations` itself, unchanged, unless the phase is `writing` a new allocation create,
 * update, reassignment or delete. Then an update or reassignment moves the named bar to the dates,
 * resource and, for an update, hours it sends; a create adds a bar for the new row, or marks the
 * row when the receipt has already added it; a delete keeps the bars it removes, marked. Every bar
 * the write changes carries `isPending: true`. A refusal, an unconfirmed outcome or the canonical
 * read after a commit leaves `writing`, so the overlay ends with the write.
 */
export function applyPendingVisualOverlay(
  allocations: Allocation[],
  phase: PlanningPhase,
  companyId: ID
): ScheduledAllocation[] {
  if (phase.kind !== 'writing' || phase.write.kind !== 'new') return allocations
  const { intent } = phase.write.execution
  // Every other operation leaves the allocation bars as confirmed.
  if (intent.operation === 'allocation.update') return buildUpdated(allocations, intent)
  if (intent.operation === 'allocation.reassign') return buildReassigned(allocations, intent)
  if (intent.operation === 'allocation.create') return buildCreated(allocations, intent, companyId)
  if (intent.operation === 'allocation.delete') return buildDeleted(allocations, intent)
  return allocations
}
