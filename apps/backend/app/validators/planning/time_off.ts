import vine from '@vinejs/vine'
import { writableFields } from '@capacitylens/shared/types/entityFields'
import { TIME_OFF_REPEAT_RULES } from '@capacitylens/shared/lib/repeatingDates'
import {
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

const timeOffCreate = vine
  .object({
    id: uuid(),
    resourceId: entityField('timeOff', 'resourceId'),
    startDate: entityField('timeOff', 'startDate'),
    endDate: entityField('timeOff', 'endDate'),
    type: entityField('timeOff', 'type'),
    note: entityField('timeOff', 'note').optional(),
  })
  .use(dateRange())

export const timeOffChanges = vine
  .object({
    resourceId: entityField('timeOff', 'resourceId').optional(),
    startDate: entityField('timeOff', 'startDate').optional(),
    endDate: entityField('timeOff', 'endDate').optional(),
    type: entityField('timeOff', 'type').optional(),
    note: entityField('timeOff', 'note').optional(),
  })
  .use(requireChanges(writableFields('timeOff')))
  .use(dateRange())

export const timeOffIntent = vine.union([
  vine.union.if(
    (value) => hasOperation(value, 'timeOff.create'),
    vine.object({ operation: vine.literal('timeOff.create'), timeOff: timeOffCreate })
  ),
  vine.union.if(
    (value) => hasOperation(value, 'timeOff.repeat'),
    // The server expands the pattern and mints the later occurrences' ids.
    vine.object({
      operation: vine.literal('timeOff.repeat'),
      timeOff: timeOffCreate,
      repeat: repeatRange(),
    })
  ),
  vine.union.if(
    (value) => hasOperation(value, 'timeOff.restoreGroup'),
    // Undo and Redo put back what a delete removed: one entry, or every entry of a repeat.
    vine.object({
      operation: vine.literal('timeOff.restoreGroup'),
      timeOff: vine
        .array(timeOffCreate)
        .minLength(1)
        .maxLength(TIME_OFF_REPEAT_RULES.maxOccurrences)
        .use(uniqueRowIds()),
    })
  ),
  vine.union.if(
    (value) => hasOperation(value, 'timeOff.deleteGroup'),
    vine
      .object({
        operation: vine.literal('timeOff.deleteGroup'),
        // A group is at most one repeat series, which is what undoing a repeat deletes.
        ids: vine.array(entityId()).minLength(1).maxLength(TIME_OFF_REPEAT_RULES.maxOccurrences),
        expectedUpdatedAts: expectedUpdatedAts(),
      })
      .use(uniqueArrayIds('ids'))
  ),
  vine.union.if(
    (value) => hasOperation(value, 'timeOff.update'),
    vine.object({
      operation: vine.literal('timeOff.update'),
      id: entityId(),
      changes: timeOffChanges,
    })
  ),
  vine.union.else(vine.object({ operation: vine.literal('timeOff.delete'), id: entityId() })),
])
