import vine from '@vinejs/vine'
import { writableFields } from '@capacitylens/shared/types/entityFields'
import { ALLOCATION_REPEAT_RULES } from '@capacitylens/shared/lib/repeatingDates'
import {
  calendarDate,
  dateRange,
  entityField,
  entityId,
  expectedUpdatedAts,
  hasOperation,
  repeatRange,
  requireChanges,
  uniqueArrayIds,
  uniqueRowIds,
  uuid,
} from '#validators/planning/fields'

const allocationCreate = vine
  .object({
    id: uuid(),
    resourceId: entityField('allocations', 'resourceId'),
    activityId: entityField('allocations', 'activityId'),
    projectId: entityField('allocations', 'projectId').optional(),
    startDate: entityField('allocations', 'startDate'),
    endDate: entityField('allocations', 'endDate'),
    hoursPerDay: entityField('allocations', 'hoursPerDay'),
    status: entityField('allocations', 'status'),
    note: entityField('allocations', 'note').optional(),
    task: entityField('allocations', 'task').optional(),
    ignoreWorkingDays: entityField('allocations', 'ignoreWorkingDays').optional(),
    // Undo recreates a deleted occurrence in the repeat series it belonged to.
    seriesId: entityId().nullable().optional(),
  })
  .use(dateRange())

export const allocationChanges = vine
  .object({
    resourceId: entityField('allocations', 'resourceId').optional(),
    activityId: entityField('allocations', 'activityId').optional(),
    projectId: entityField('allocations', 'projectId').optional(),
    startDate: entityField('allocations', 'startDate').optional(),
    endDate: entityField('allocations', 'endDate').optional(),
    hoursPerDay: entityField('allocations', 'hoursPerDay').optional(),
    status: entityField('allocations', 'status').optional(),
    note: entityField('allocations', 'note').optional(),
    task: entityField('allocations', 'task').optional(),
    ignoreWorkingDays: entityField('allocations', 'ignoreWorkingDays').optional(),
  })
  .use(dateRange())

const occurrence = vine
  .object({ id: uuid(), startDate: calendarDate(), endDate: calendarDate() })
  .use(dateRange())

const duplicateIdIsDistinct = vine.createRule((value, _options, field) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return
  const { sourceAllocationId, occurrence: duplicate } = value as {
    sourceAllocationId?: unknown
    occurrence?: { id?: unknown }
  }
  if (
    typeof sourceAllocationId === 'string' &&
    typeof duplicate?.id === 'string' &&
    sourceAllocationId !== duplicate.id
  ) {
    return
  }
  field.report('The duplicated allocation must have a new ID.', 'distinctIds', field)
})

export const allocationIntent = vine
  .union([
    vine.union.if(
      (value) => hasOperation(value, 'allocation.create'),
      vine.object({ operation: vine.literal('allocation.create'), allocation: allocationCreate })
    ),
    vine.union.if(
      (value) => hasOperation(value, 'allocation.update'),
      vine.object({
        operation: vine.literal('allocation.update'),
        id: entityId(),
        changes: allocationChanges.use(requireChanges(writableFields('allocations'))),
      })
    ),
    vine.union.if(
      (value) => hasOperation(value, 'allocation.reassign'),
      // A drag onto another row names only the target and dates; the server decides the load.
      vine
        .object({
          operation: vine.literal('allocation.reassign'),
          id: entityId(),
          resourceId: entityId(),
          startDate: calendarDate(),
          endDate: calendarDate(),
        })
        .use(dateRange())
    ),
    vine.union.if(
      (value) => hasOperation(value, 'allocation.delete'),
      vine.object({
        operation: vine.literal('allocation.delete'),
        id: entityId(),
        // `future` deletes this occurrence and every later one in its repeat series.
        scope: vine.literal('future').optional(),
        expectedUpdatedAts: expectedUpdatedAts(),
      })
    ),
    vine.union.if(
      (value) => hasOperation(value, 'allocation.deleteGroup'),
      vine
        .object({
          operation: vine.literal('allocation.deleteGroup'),
          // A group is at most one repeat series, which is what undoing a repeat deletes.
          ids: vine
            .array(entityId())
            .minLength(1)
            .maxLength(ALLOCATION_REPEAT_RULES.maxOccurrences),
          expectedUpdatedAts: expectedUpdatedAts(),
        })
        .use(uniqueArrayIds('ids'))
    ),
    vine.union.if(
      (value) => hasOperation(value, 'allocation.restoreGroup'),
      // Undo and Redo put back what a delete removed: one booking, or occurrences of one series.
      vine.object({
        operation: vine.literal('allocation.restoreGroup'),
        allocations: vine
          .array(allocationCreate)
          .minLength(1)
          .maxLength(ALLOCATION_REPEAT_RULES.maxOccurrences)
          .use(uniqueRowIds()),
      })
    ),
    vine.union.if(
      (value) => hasOperation(value, 'allocation.createGroup'),
      // The server expands the pattern and mints the later occurrences' ids.
      vine.object({
        operation: vine.literal('allocation.createGroup'),
        allocation: allocationCreate,
        repeat: repeatRange(),
      })
    ),
    vine.union.if(
      (value) => hasOperation(value, 'allocation.duplicate'),
      vine
        .object({
          operation: vine.literal('allocation.duplicate'),
          sourceAllocationId: entityId(),
          occurrence,
        })
        .use(duplicateIdIsDistinct())
    ),
  ])
  .otherwise((_value, field) =>
    field.report('Unsupported allocation operation.', 'unsupportedOperation', field)
  )
