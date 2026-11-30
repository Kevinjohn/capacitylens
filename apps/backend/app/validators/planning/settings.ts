import vine from '@vinejs/vine'
import { entityField, requireChanges, weekdays } from '#validators/planning/fields'

export const settingsChanges = {
  name: entityField('companies', 'name').optional(),
  color: entityField('companies', 'color').optional(),
  weekStartsOn: entityField('companies', 'weekStartsOn').optional(),
  timezone: entityField('companies', 'timezone').optional(),
  schedulingMode: entityField('companies', 'schedulingMode').optional(),
  // A company keeps at least one working day, and says so in its own words.
  workingDays: weekdays()
    .use(
      vine.createRule((value, _options, field) => {
        if (value === null || (Array.isArray(value) && value.length > 0)) return
        field.report('Working days must contain a working day.', 'workingDays', field)
      })()
    )
    .nullable()
    .optional(),
  disciplinesEnabled: entityField('companies', 'disciplinesEnabled').optional(),
  placeholdersEnabled: entityField('companies', 'placeholdersEnabled').optional(),
  externalEnabled: entityField('companies', 'externalEnabled').optional(),
  inlineActivityCreateEnabled: entityField('companies', 'inlineActivityCreateEnabled').optional(),
  showTaskFieldInSchedule: entityField('companies', 'showTaskFieldInSchedule').optional(),
  capacityOverviewAccess: entityField('companies', 'capacityOverviewAccess').optional(),
  dateStyle: entityField('companies', 'dateStyle').optional(),
}

export const settingsIntent = vine.object({
  operation: vine.literal('settings.update'),
  // `language` is frozen at company creation, so the writable list here leaves it out.
  changes: vine.object(settingsChanges).use(requireChanges(Object.keys(settingsChanges))),
})
