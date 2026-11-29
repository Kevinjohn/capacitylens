import vine from '@vinejs/vine'
import { areHalfDaysWithinWorkingDays } from '@capacitylens/shared/domain/resourceWorkingPattern'
import { getResourceKindRule, holdsFixedValue } from '@capacitylens/shared/domain/resourceKind'
import { normalizeUserText } from '@capacitylens/shared/lib/strings'
import {
  entityField,
  entityId,
  hasOperation,
  requireChanges,
  uuid,
  weekdays,
} from '#validators/planning/fields'

const resourceFields = {
  kind: entityField('resources', 'kind'),
  name: entityField('resources', 'name'),
  jobTitle: entityField('resources', 'jobTitle'),
  avatarUrl: entityField('resources', 'avatarUrl'),
  disciplineId: entityField('resources', 'disciplineId'),
  employmentType: entityField('resources', 'employmentType'),
  engagement: entityField('resources', 'engagement'),
  workingHoursPerDay: entityField('resources', 'workingHoursPerDay'),
  workingDays: entityField('resources', 'workingDays'),
  halfDays: entityField('resources', 'halfDays'),
  projectId: entityField('resources', 'projectId'),
  color: entityField('resources', 'color'),
  isFavourite: entityField('resources', 'isFavourite'),
  firstAvailableDate: entityField('resources', 'firstAvailableDate'),
  lastAvailableDate: entityField('resources', 'lastAvailableDate'),
}
export const resourceChanges = {
  name: resourceFields.name.optional(),
  jobTitle: resourceFields.jobTitle.optional(),
  avatarUrl: resourceFields.avatarUrl.optional(),
  disciplineId: resourceFields.disciplineId.optional(),
  employmentType: resourceFields.employmentType.optional(),
  engagement: resourceFields.engagement.optional(),
  workingHoursPerDay: resourceFields.workingHoursPerDay.optional(),
  // A change cannot empty the working week; a new person's empty week is refused with its kind.
  workingDays: weekdays().minLength(1).optional(),
  halfDays: resourceFields.halfDays.optional(),
  projectId: resourceFields.projectId.optional(),
  color: resourceFields.color.optional(),
  isFavourite: resourceFields.isFavourite.optional(),
  firstAvailableDate: resourceFields.firstAvailableDate.optional(),
  lastAvailableDate: resourceFields.lastAvailableDate.optional(),
}

export const resourceIntent = vine.union([
  vine.union.if(
    (value) => hasOperation(value, 'resource.create'),
    vine.object({
      operation: vine.literal('resource.create'),
      id: uuid(),
      fields: vine.object(resourceFields).use(
        vine.createRule((value, _options, field) => {
          if (value === null || typeof value !== 'object' || Array.isArray(value)) return
          const fields = value as Record<string, unknown>
          const rule = getResourceKindRule(fields.kind)
          // Only a person keeps their own working days, so only a person can leave them empty.
          if (
            rule !== undefined &&
            rule.fixed.workingDays === undefined &&
            Array.isArray(fields.workingDays) &&
            fields.workingDays.length === 0
          ) {
            field.report('A person must have at least one working day.', 'workingDays', field)
          }
          if (
            rule?.requiresName !== false &&
            (typeof fields.name !== 'string' || normalizeUserText(fields.name).length === 0)
          ) {
            field.report('A person or external resource name is required.', 'name', field)
          }
          if (
            typeof fields.firstAvailableDate === 'string' &&
            typeof fields.lastAvailableDate === 'string' &&
            fields.firstAvailableDate > fields.lastAvailableDate
          ) {
            field.report(
              'First available date cannot follow last available date.',
              'dateRange',
              field
            )
          }
          // Only an external resource fixes its colour.
          if (rule && !holdsFixedValue(rule, 'color', fields.color)) {
            field.report('External resources must use the neutral color.', 'resourceColor', field)
          }
          for (const key of ['workingDays', 'halfDays'] as const) {
            if (rule && !holdsFixedValue(rule, key, fields[key])) {
              field.report(`${key} must match the resource kind defaults.`, key, field)
            }
          }
          const capacityFields = ['employmentType', 'engagement', 'workingHoursPerDay'] as const
          if (rule && capacityFields.some((key) => !holdsFixedValue(rule, key, fields[key]))) {
            // A placeholder fixes only its engagement among these.
            if (fields.kind === 'external') {
              field.report(
                'External capacity fields must match defaults.',
                'externalDefaults',
                field
              )
            } else {
              field.report('Placeholder engagement must match defaults.', 'engagement', field)
            }
          }
          const halfDays = fields.halfDays
          const workingDays = fields.workingDays
          if (
            Array.isArray(halfDays) &&
            Array.isArray(workingDays) &&
            !areHalfDaysWithinWorkingDays(workingDays, halfDays)
          ) {
            field.report('Half days must be included in working days.', 'halfDays', field)
          }
        })()
      ),
    })
  ),
  vine.union.if(
    (value) => hasOperation(value, 'resource.update'),
    vine.object({
      operation: vine.literal('resource.update'),
      id: entityId(),
      changes: vine
        .object(resourceChanges)
        // `kind` cannot change after create, so the writable list here leaves it out.
        .use(requireChanges(Object.keys(resourceChanges)))
        .use(
          vine.createRule((value, _options, field) => {
            if (value === null || typeof value !== 'object' || Array.isArray(value)) return
            const changes = value as Record<string, unknown>
            const halfDays = changes.halfDays
            const workingDays = changes.workingDays
            if (
              Array.isArray(halfDays) &&
              Array.isArray(workingDays) &&
              !areHalfDaysWithinWorkingDays(workingDays, halfDays)
            ) {
              field.report('Half days must be included in working days.', 'halfDays', field)
            }
          })()
        ),
    })
  ),
  vine.union.else(
    vine.object({
      operation: vine.enum(['resource.archive', 'resource.restore'] as const),
      id: entityId(),
    })
  ),
])
