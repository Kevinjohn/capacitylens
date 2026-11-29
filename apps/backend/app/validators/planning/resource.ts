import vine from '@vinejs/vine'
import {
  EMPLOYMENT_TYPES,
  MAX_HOURS_PER_DAY,
  RESOURCE_ENGAGEMENTS,
  RESOURCE_KINDS,
} from '@capacitylens/shared/types/entities'
import { areHalfDaysWithinWorkingDays } from '@capacitylens/shared/domain/resourceWorkingPattern'
import { getResourceKindRule, holdsFixedValue } from '@capacitylens/shared/domain/resourceKind'
import { normalizeUserText } from '@capacitylens/shared/lib/strings'
import {
  boolean,
  calendarDate,
  entityId,
  nullableId,
  nullableUserText,
  number,
  hasOperation,
  presetColor,
  requireChanges,
  resourceAvatar,
  userText,
  uuid,
  weekdays,
} from '#validators/planning/fields'

const resourceFields = {
  kind: vine.enum(RESOURCE_KINDS),
  name: nullableUserText(),
  jobTitle: userText(),
  avatarUrl: resourceAvatar(),
  disciplineId: nullableId(),
  employmentType: vine.enum(EMPLOYMENT_TYPES),
  engagement: vine.enum(RESOURCE_ENGAGEMENTS),
  workingHoursPerDay: number()
    .max(MAX_HOURS_PER_DAY)
    .use(
      vine.createRule((value, _options, field) => {
        if (typeof value === 'number' && value > 0) return
        field.report('Working hours must be greater than zero.', 'positiveHours', field)
      })()
    ),
  workingDays: weekdays(),
  halfDays: weekdays(),
  projectId: nullableId(),
  color: presetColor(true),
  isFavourite: boolean().nullable(),
  firstAvailableDate: calendarDate().nullable(),
  lastAvailableDate: calendarDate().nullable(),
}
export const resourceChanges = {
  name: resourceFields.name.optional(),
  jobTitle: resourceFields.jobTitle.optional(),
  avatarUrl: resourceFields.avatarUrl.optional(),
  disciplineId: resourceFields.disciplineId.optional(),
  employmentType: resourceFields.employmentType.optional(),
  engagement: resourceFields.engagement.optional(),
  workingHoursPerDay: resourceFields.workingHoursPerDay.optional(),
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
