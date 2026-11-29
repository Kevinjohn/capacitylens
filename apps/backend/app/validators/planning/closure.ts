import vine from '@vinejs/vine'
import { writableFields } from '@capacitylens/shared/types/entityFields'
import {
  dateRange,
  entityField,
  entityId,
  hasOperation,
  requireChanges,
  uuid,
} from '#validators/planning/fields'

const closureFields = {
  name: entityField('closures', 'name'),
  startDate: entityField('closures', 'startDate'),
  endDate: entityField('closures', 'endDate'),
}
export const closureChanges = {
  name: closureFields.name.optional(),
  startDate: closureFields.startDate.optional(),
  endDate: closureFields.endDate.optional(),
}
export const closureIntent = vine.union([
  vine.union.if(
    (value) => hasOperation(value, 'closure.create'),
    vine.object({
      operation: vine.literal('closure.create'),
      id: uuid(),
      fields: vine.object(closureFields).use(dateRange()),
    })
  ),
  vine.union.if(
    (value) => hasOperation(value, 'closure.update'),
    vine.object({
      operation: vine.literal('closure.update'),
      id: entityId(),
      changes: vine
        .object(closureChanges)
        .use(requireChanges(writableFields('closures')))
        .use(dateRange()),
    })
  ),
  vine.union.else(vine.object({ operation: vine.literal('closure.delete'), id: entityId() })),
])
