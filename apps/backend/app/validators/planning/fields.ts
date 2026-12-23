import vine, { type VineEnum } from '@vinejs/vine'
import { isValidISODate } from '@capacitylens/shared/lib/isoDates'
import { isIsoTimestamp } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { isWeekdaySet } from '@capacitylens/shared/lib/workingWeek'
import type { AppDataKey } from '@capacitylens/shared/types/entities'
import { parseResourceAvatarUrl } from '#services/planning/rules/resource_avatar_url'
import {
  ENTITY_FIELDS,
  type FieldSpec,
  type WritableField,
} from '@capacitylens/shared/types/entityFields'
import {
  ENTITY_ID_PATTERN,
  FIELD_LIMITS,
  findTextProblem,
  isAcceptedColor,
  isBlankText,
  isSupportedTimeZone,
} from '#services/planning/rules/entity_field_rules'

// Vine field builders and intent-matching helpers shared by every planning validator. A request
// schema takes each entity field from `entityField`, which reads the field's kind and limits from
// the shared field table that the merged-row check and the company import also follow; the request
// schemas keep the sentences they report.

export const uuid = () => vine.string().uuid()
// Existing rows retain their stable identifiers during the transport transition.
export const entityId = () => vine.string().regex(ENTITY_ID_PATTERN)
const number = () => vine.number({ strict: true })
const boolean = () => vine.boolean({ strict: true })
const userText = (multiline = false, required = false) =>
  vine.string().use(
    vine.createRule((value, _options, field) => {
      if (typeof value !== 'string') return
      const problem = findTextProblem(value, multiline)
      if (problem === 'unsupported') {
        field.report('Text contains unsupported characters.', 'text', field)
        return
      }
      if (required && isBlankText(value, multiline)) {
        field.report('Text is required.', 'text', field)
        return
      }
      if (problem === 'tooLong') field.report('Text is too long.', 'text', field)
    })()
  )
export const calendarDate = () =>
  vine.string().use(
    vine.createRule((value, _options, field) => {
      if (typeof value === 'string' && isValidISODate(value)) return
      field.report('The {{ field }} field must be a valid calendar date.', 'date', field)
    })()
  )
export const revision = () =>
  number()
    .min(0)
    .use(
      vine.createRule((value, _options, field) => {
        if (Number.isSafeInteger(value)) return
        field.report('The {{ field }} field must be a safe integer.', 'safeInteger', field)
      })()
    )
/** A number within the field's inclusive range, reported in Vine's own sentences. */
const numberInRange = (range: { min: number; max: number }) =>
  number().min(range.min).max(range.max)
/** Working hours: above none and at most a full day. */
const workingHours = (range: { greaterThan: number; max: number }) =>
  number()
    .max(range.max)
    .use(
      vine.createRule((value, _options, field) => {
        if (typeof value === 'number' && value > range.greaterThan) return
        field.report('Working hours must be greater than zero.', 'positiveHours', field)
      })()
    )
const sortOrder = () =>
  number().use(
    vine.createRule((value, _options, field) => {
      if (Number.isSafeInteger(value)) return
      field.report('Sort order must be a safe integer.', 'safeInteger', field)
    })()
  )
const timeZone = () =>
  vine.string().use(
    vine.createRule((value, _options, field) => {
      if (isSupportedTimeZone(value)) return
      field.report('The timezone must be supported.', 'timezone', field)
    })()
  )
const weekStart = () => vine.enum([0, 1] as const)
const weekday = vine.enum([0, 1, 2, 3, 4, 5, 6] as const)
const presetColor = (allowNeutral = false) =>
  vine.string().use(
    vine.createRule((value, _options, field) => {
      if (isAcceptedColor(value, { neutral: allowNeutral })) return
      field.report('The color must be a preset color.', 'presetColor', field)
    })()
  )
const resourceAvatar = () =>
  vine
    .string()
    .use(
      vine.createRule((value, _options, field) => {
        const parsed = parseResourceAvatarUrl(value)
        if (value === null || (parsed !== null && parsed !== undefined)) return
        field.report('Avatar URL must be HTTPS without embedded credentials.', 'avatarUrl', field)
      })()
    )
    .nullable()
export const weekdays = () =>
  vine.array(weekday).use(
    vine.createRule((value, _options, field) => {
      if (isWeekdaySet(value)) return
      field.report('Weekdays must be distinct values from 0 to 6.', 'weekdays', field)
    })()
  )

type Specs = typeof ENTITY_FIELDS
/** The request schema of each field kind that a planning change can carry. */
interface KindSchemas {
  identifier: ReturnType<typeof entityId>
  text: ReturnType<typeof userText>
  note: ReturnType<typeof userText>
  boolean: ReturnType<typeof boolean>
  number: ReturnType<typeof number>
  date: ReturnType<typeof calendarDate>
  weekdays: ReturnType<typeof weekdays>
  color: ReturnType<typeof presetColor>
  avatar: ReturnType<typeof resourceAvatar>
  timezone: ReturnType<typeof timeZone>
  weekStart: ReturnType<typeof weekStart>
}
type KindSchema<S> = S extends {
  kind: 'choice'
  choices: infer Choices extends readonly (string | number)[]
}
  ? VineEnum<Choices>
  : S extends { kind: infer Kind extends keyof KindSchemas }
    ? KindSchemas[Kind]
    : never
type NullableSchema<T> = T extends { nullable(): infer Nullable } ? Nullable : never
/** The request schema `entityField` returns for one field of a table. */
export type EntityFieldSchema<
  T extends AppDataKey,
  F extends keyof Specs[T],
> = Specs[T][F] extends {
  nullable: true
  kind: Exclude<keyof KindSchemas | 'choice', 'avatar'>
}
  ? NullableSchema<KindSchema<Specs[T][F]>>
  : KindSchema<Specs[T][F]>

/** The request schema of a number field, from the limits the field adds to its kind. */
function buildNumberSchema(field: string) {
  const limits = FIELD_LIMITS[field]
  if (limits?.range) return numberInRange(limits.range)
  if (limits?.aboveRange) return workingHours(limits.aboveRange)
  if (limits?.safeInteger) return sortOrder()
  return number()
}

function buildKindSchema(table: AppDataKey, field: string, spec: FieldSpec) {
  switch (spec.kind) {
    case 'identifier':
      return entityId()
    case 'text':
      // A required name must have visible text; a nullable one is checked by its row rule.
      return userText(false, FIELD_LIMITS[field]?.notBlank === true && spec.nullable !== true)
    case 'note':
      return userText(true)
    case 'boolean':
      return boolean()
    case 'number':
      return buildNumberSchema(field)
    case 'date':
      return calendarDate()
    case 'weekdays':
      return weekdays()
    case 'color':
      // Any resource may send the neutral colour; its row rule keeps it to external resources.
      return presetColor(table === 'resources')
    case 'timezone':
      return timeZone()
    case 'weekStart':
      return weekStart()
    case 'choice':
      return vine.enum(spec.choices ?? [])
    case 'avatar':
    case 'timestamp':
      throw new TypeError(`${table}.${field} has no plain ${spec.kind} request schema.`)
  }
}

/**
 * The request schema of one entity field, from its kind, nullability, choices and limits in the
 * shared field table. Callers add `.optional()` and any rule that joins fields.
 */
export function entityField<T extends AppDataKey, F extends WritableField<T> & string>(
  table: T,
  field: F
): EntityFieldSchema<T, F> {
  const specs: Record<string, FieldSpec> = ENTITY_FIELDS[table]
  // `F` is a writable field of `table`, so the table holds its spec.
  const spec = specs[field] as FieldSpec
  // The avatar schema already accepts null.
  if (spec.kind === 'avatar') return resourceAvatar() as EntityFieldSchema<T, F>
  const schema = buildKindSchema(table, field, spec)
  const result = spec.nullable ? schema.nullable() : schema
  // The switch above builds the schema `EntityFieldSchema` names for this field's spec.
  return result as EntityFieldSchema<T, F>
}

export const dateRange = vine.createRule((value, _options, field) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return
  const { startDate, endDate } = value as { startDate?: unknown; endDate?: unknown }
  if (typeof startDate === 'string' && typeof endDate === 'string' && startDate > endDate) {
    field.report('The end date must be on or after the start date.', 'dateRange', field)
  }
})

export const hasOperation = (value: unknown, operation: string): boolean =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  (value as { operation?: unknown }).operation === operation

export const hasOperationPrefix = (value: unknown, prefix: string): boolean =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  typeof (value as { operation?: unknown }).operation === 'string' &&
  (value as { operation: string }).operation.startsWith(prefix)

export const hasEntity = (value: unknown, entity: string): boolean =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  (value as { entity?: unknown }).entity === entity

/** A stored row's `updatedAt`. Only the canonical `toISOString()` form passes, because the server
 * compares it as a string. */
const rowTimestamp = () =>
  vine.string().use(
    vine.createRule((value, _options, field) => {
      if (isIsoTimestamp(value)) return
      field.report(
        'The {{ field }} field must be a UTC timestamp with milliseconds.',
        'timestamp',
        field
      )
    })()
  )

/** The `updatedAt` the page holds for each row a group delete removes, by row id; the server refuses
 * the whole delete when any of its rows has moved on or is not named. */
export const expectedUpdatedAts = () => vine.record(rowTimestamp()).optional()

export const meta = () => ({
  mutationId: uuid(),
  /** Optional revision observed by the caller; concurrency is enforced per row via `expectedUpdatedAt`. */
  baseRevision: revision().optional(),
  /** The edited row's `updatedAt` when its form opened; an update refuses a row that has moved on. */
  expectedUpdatedAt: rowTimestamp().optional(),
})

export const requireChanges = (allowedFields: readonly string[]) =>
  vine.createRule((value, _options, field) => {
    if (
      value !== null &&
      typeof value === 'object' &&
      Object.keys(value).some((key) => allowedFields.includes(key))
    ) {
      return
    }
    field.report('At least one writable field is required.', 'emptyChanges', field)
  })()

const hasKind = (value: unknown, kind: string): boolean =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  (value as { kind?: unknown }).kind === kind

/** A repeat cadence, the wire form of the shared `RepeatPattern`. */
export const repeatPattern = () =>
  vine
    .union([
      vine.union.if(
        (value) => hasKind(value, 'weeks'),
        vine.object({ kind: vine.literal('weeks'), interval: vine.enum([1, 2, 3, 4] as const) })
      ),
      vine.union.if(
        (value) => hasKind(value, 'monthly-date'),
        vine.object({ kind: vine.literal('monthly-date') })
      ),
      vine.union.if(
        (value) => hasKind(value, 'monthly-last-weekday'),
        vine.object({ kind: vine.literal('monthly-last-weekday') })
      ),
    ])
    .otherwise((_value, field) =>
      field.report('Unsupported repeat pattern.', 'unsupportedPattern', field)
    )

/** A repeat's pattern and its inclusive last start date; the server generates the occurrences. */
export const repeatRange = () => vine.object({ pattern: repeatPattern(), until: calendarDate() })

export const uniqueArrayIds = (property: 'ids') =>
  vine.createRule((value, _options, field) => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return
    const ids = (value as Record<string, unknown>)[property]
    if (!Array.isArray(ids)) return
    if (ids.some((id) => typeof id !== 'string') || new Set(ids).size !== ids.length) {
      field.report('Entity IDs must be unique.', 'distinctIds', field)
    }
  })()

/** The rows a group restore creates: at most one repeat series, each under its own id. */
export const uniqueRowIds = vine.createRule((value, _options, field) => {
  if (!Array.isArray(value)) return
  if (new Set(value.map((row: { id?: unknown } | null) => row?.id)).size !== value.length) {
    field.report('Entity IDs must be unique.', 'distinctIds', field)
  }
})
