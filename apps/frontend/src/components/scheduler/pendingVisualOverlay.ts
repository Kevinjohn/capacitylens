import type { PlanningIntent } from '@/api/planningContracts'
import { listDeletedAllocations } from '@/data/planning/planningIntents'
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
  created: IntentFor<'allocation.create'>['allocation'],
  companyId: ID
): ScheduledAllocation[] {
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
  const deleted = new Set(
    listDeletedAllocations(allocations, intent.id, intent.scope === 'future').map((row) => row.id)
  )
  return deleted.size === 0
    ? allocations
    : markPendingWhere(allocations, (row) => deleted.has(row.id))
}

function applyIntentOverlay(
  allocations: ScheduledAllocation[],
  intent: PlanningIntent,
  companyId: ID
): ScheduledAllocation[] {
  // Every other operation leaves the allocation bars as confirmed.
  if (intent.operation === 'allocation.update') return buildUpdated(allocations, intent)
  if (intent.operation === 'allocation.reassign') return buildReassigned(allocations, intent)
  if (intent.operation === 'allocation.create') {
    return buildCreated(allocations, intent.allocation, companyId)
  }
  if (intent.operation === 'allocation.restoreGroup') {
    return intent.allocations.reduce<ScheduledAllocation[]>(
      (drawn, restored) => buildCreated(drawn, restored, companyId),
      allocations
    )
  }
  if (intent.operation === 'allocation.delete') return buildDeleted(allocations, intent)
  return allocations
}

/**
 * Draws the in-flight planning write and any queued follow-up writes over the confirmed
 * allocations, so rapid drags, resizes or reassignments stay where they land before the server
 * answers. Pure: the confirmed rows are never changed, and the projection is for drawing only;
 * capacity, utilisation and conflicts stay computed from the confirmed rows.
 *
 * Returns `allocations` itself, unchanged, unless the phase is `writing` an allocation create,
 * restore, update, reassignment or delete. Every bar a pending write changes carries `isPending: true`.
 */
export function applyPendingVisualOverlay(
  allocations: Allocation[],
  phase: PlanningPhase,
  companyId: ID
): ScheduledAllocation[] {
  if (phase.kind !== 'writing') return allocations
  const pending = phase.queued ? [phase.write, ...phase.queued] : [phase.write]
  let current: ScheduledAllocation[] = allocations
  for (const write of pending) {
    current = applyIntentOverlay(current, write.execution.intent, companyId)
  }
  return current
}
