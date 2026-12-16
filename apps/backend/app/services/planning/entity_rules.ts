import { errors } from '@vinejs/vine'
import type {
  Company,
  AppData,
  ResourceKind,
  ScopedEntityKey,
  Weekday,
} from '@capacitylens/shared/types/entities'
import { areHalfDaysWithinWorkingDays } from '#services/planning/rules/resource_working_pattern'
import {
  getResourceKindRule,
  holdsFixedValue,
  listFixedFields,
  type KindFixedField,
  type KindUnusedField,
} from '#services/planning/rules/resource_kind'
import { cleanText } from '@capacitylens/shared/lib/strings'
import { hasUsablePrivateCodeName } from '@capacitylens/shared/domain/privateNames'
import { fillNullableFields } from '@capacitylens/shared/types/nullableFields'
import { isLifecycleEntityKey } from '@capacitylens/shared/domain/lifecycle'
import { requiredFields } from '@capacitylens/shared/types/entityFields'
import { asRecord } from '#services/planning/writer'
import { isEntityId } from '#services/planning/rules/entity_field_rules'
import { assertEntityDomain, type EntityWrite } from '#services/planning/entity_validation/domain'
import { normalizeValidWrite } from '#services/planning/entity_validation/normalization'
import {
  listHiddenFields,
  getRestriction,
  isPrivateRowRestricted,
} from '#services/planning/restricted_fields'
import { createServerRevision } from '#services/planning/server_timestamp'
import type { PlanningAccessGrant } from '#services/planning/access_grant'
import PlanningAuthorizationException from '#exceptions/planning_authorization_exception'
import EntityWriteException from '#exceptions/entity_write_exception'
import PlanningConflictException from '#exceptions/planning_conflict_exception'

/** Server-owned values every new row of a table starts with, before validation. */
const CREATE_DEFAULTS: Partial<Record<ScopedEntityKey, Record<string, unknown>>> = {
  clients: { builtin: null },
  allocations: { seriesId: null },
  resources: { avatarUrl: null, halfDays: [], engagement: 'studio' },
}
/** Fields a new row may not supply: lifecycle state and the Internal client flag. */
const SERVER_SET_ON_CREATE = new Set(['archivedAt', 'builtin'])

/** Applies a new row's server-owned defaults; lifecycle tables start active. */
export function applyCreateDefaults(table: ScopedEntityKey, candidate: Record<string, unknown>) {
  const defaults: Record<string, unknown> = {
    ...(isLifecycleEntityKey(table) ? { archivedAt: null } : {}),
    ...CREATE_DEFAULTS[table],
  }
  for (const [field, value] of Object.entries(defaults)) {
    if (SERVER_SET_ON_CREATE.has(field)) candidate[field] = value
    else candidate[field] ??= Array.isArray(value) ? [...value] : value
  }
}

const isEmptyValue = (value: unknown) => value === undefined || value === null || value === false

/** Refuses a write that names a restricted field the caller may not change. */
export function assertMayWriteRestrictedFields(
  table: ScopedEntityKey,
  fields: Record<string, unknown>,
  accessGrant: PlanningAccessGrant,
  mode: 'create' | 'update'
) {
  const rule = getRestriction(table, accessGrant)
  if (!rule) return
  const named = rule.fields.some(
    (field) =>
      Object.hasOwn(fields, field) &&
      !(mode === 'create' && rule.emptyAllowedOnCreate && isEmptyValue(fields[field]))
  )
  if (named) throw new PlanningAuthorizationException(rule.refusal)
}

const IMMUTABLE_COMPANY_FIELDS = ['language', 'weekStartsOn', 'timezone'] as const

function reject(field: string, reason: string): never {
  throw new EntityWriteException(`${field} ${reason}.`)
}

/** Keeps a restricted caller's write from changing what it cannot see: stored values win. */
function pinHiddenFields(
  table: ScopedEntityKey,
  candidate: Record<string, unknown>,
  existing: Record<string, unknown> | undefined,
  accessGrant: PlanningAccessGrant
) {
  const rule = getRestriction(table, accessGrant)
  if (!rule) return
  const privateRow = existing?.isPrivate === true
  const keepsStored = rule.privateRowFields.length === 0 || privateRow
  for (const field of rule.fields) {
    const stored = existing?.[field]
    if (keepsStored && stored !== null && stored !== undefined) candidate[field] = stored
    else delete candidate[field]
  }
  if (privateRow) {
    for (const field of rule.privateRowFields) candidate[field] = existing[field]
  }
}

/** Why a requested value breaks its resource kind's fixed value. */
function describeFixedRefusal(kind: ResourceKind, field: KindFixedField) {
  if (field === 'workingDays' || field === 'halfDays') {
    return "must match this resource kind's defaults"
  }
  if (field === 'color') return 'must be the external resource colour'
  if (kind === 'placeholder') return 'must be studio for a placeholder'
  return "must match an external resource's defaults"
}

/** Refuses a requested value in a field its resource kind leaves unused. */
function refuseUnusedField(kind: ResourceKind, field: KindUnusedField): never {
  if (field === 'isFavourite') reject(field, 'is not used by placeholders')
  if (field === 'avatarUrl') {
    throw new EntityWriteException('Only a person can have an avatar URL.')
  }
  if (field === 'firstAvailableDate' || field === 'lastAvailableDate') {
    reject(field, 'is only used by people')
  }
  reject(
    field,
    kind === 'person' ? 'is only used by placeholders' : 'is not used by external resources'
  )
}

/** The resource kind's rule on the merged row; only the fields the write names are refused. */
function assertResourceFields(
  requested: Record<string, unknown>,
  candidate: Record<string, unknown>
) {
  const kind = candidate.kind
  const rule = getResourceKindRule(kind)
  if (
    rule?.requiresName !== false &&
    (typeof candidate.name !== 'string' || cleanText(candidate.name).length === 0)
  ) {
    throw new EntityWriteException('A person or external company name is required.')
  }
  // The row's kind passed the field check, so an unknown kind cannot reach here.
  if (!rule) return
  const resourceKind = kind as ResourceKind
  for (const field of listFixedFields(rule)) {
    if (Object.hasOwn(requested, field) && !holdsFixedValue(rule, field, candidate[field])) {
      reject(field, describeFixedRefusal(resourceKind, field))
    }
  }
  for (const field of rule.unused) {
    if (requested[field] !== undefined && requested[field] !== null) {
      refuseUnusedField(resourceKind, field)
    }
  }
  if (resourceKind !== 'person') return
  const first = candidate.firstAvailableDate
  const last = candidate.lastAvailableDate
  if (typeof first === 'string' && typeof last === 'string' && first > last) {
    reject('firstAvailableDate', 'cannot be after lastAvailableDate')
  }
  const days = candidate.workingDays
  const halves = candidate.halfDays
  if (Array.isArray(days) && Array.isArray(halves) && !areHalfDaysWithinWorkingDays(days, halves)) {
    reject('halfDays', 'must be included in workingDays')
  }
}

/** Lifecycle state changes only through its archive and restore actions. */
function assertLifecycleUnchanged(
  requested: Record<string, unknown>,
  candidate: Record<string, unknown>,
  existing: Record<string, unknown> | undefined
) {
  if (
    Object.hasOwn(requested, 'archivedAt') &&
    requested.archivedAt !== (existing?.archivedAt ?? null)
  ) {
    throw new EntityWriteException('archivedAt is managed by its lifecycle action.')
  }
  candidate.archivedAt = existing?.archivedAt ?? null
}

/** A table's own rules on its validated row, before the row's text is cleaned. */
type FieldRule = (
  requested: Record<string, unknown>,
  candidate: Record<string, unknown>,
  existing: Record<string, unknown> | undefined,
  accessGrant: PlanningAccessGrant
) => void

function assertPrivateCodeName(
  _requested: Record<string, unknown>,
  candidate: Record<string, unknown>,
  _existing: Record<string, unknown> | undefined,
  accessGrant: PlanningAccessGrant
) {
  if (accessGrant.canSeePrivateNames && !hasUsablePrivateCodeName(candidate)) {
    throw new EntityWriteException('A private client or project requires a code name.')
  }
}

const FIELD_RULES: Partial<Record<ScopedEntityKey, FieldRule>> = {
  clients: assertPrivateCodeName,
  projects: assertPrivateCodeName,
  // An allocation's repeat series is fixed when it is created.
  allocations: (requested, candidate, existing) => {
    if (!existing) return
    if (Object.hasOwn(requested, 'seriesId') && requested.seriesId !== existing.seriesId) {
      throw new EntityWriteException('seriesId is fixed after creation.')
    }
    candidate.seriesId = existing.seriesId ?? null
  },
  // A person keeps the stored availability dates an update does not name.
  resources: (requested, candidate, existing) => {
    if (existing && candidate.kind === 'person') {
      for (const field of ['firstAvailableDate', 'lastAvailableDate'] as const) {
        if (!Object.hasOwn(requested, field) && typeof existing[field] === 'string') {
          candidate[field] = existing[field]
        }
      }
    }
    assertResourceFields(requested, candidate)
  },
  closures: (_requested, candidate) => {
    if (typeof candidate.name !== 'string' || cleanText(candidate.name).length === 0) {
      throw new EntityWriteException('Closure name is required.')
    }
  },
}

/** Keep typed settings and entity writes on one set of frozen-field rules. */
export function assertFrozenCompanyFields(
  requested: Record<string, unknown>,
  candidate: Record<string, unknown>,
  existing: Partial<Pick<Company, (typeof IMMUTABLE_COMPANY_FIELDS)[number]>>
) {
  for (const field of IMMUTABLE_COMPANY_FIELDS) {
    if (
      Object.hasOwn(requested, field) &&
      existing[field] !== undefined &&
      existing[field] !== null &&
      requested[field] !== existing[field]
    ) {
      throw new PlanningConflictException(
        'Language, week start and time zone are set when the company is created and cannot be changed.'
      )
    }
    if (!Object.hasOwn(requested, field) && existing[field] !== undefined) {
      candidate[field] = existing[field]
    }
  }
}

function buildValidationView(
  table: ScopedEntityKey,
  candidate: Record<string, unknown>,
  existing: Record<string, unknown> | undefined,
  accessGrant: PlanningAccessGrant
) {
  const visible = { ...candidate }
  for (const field of listHiddenFields(table, accessGrant, existing)) delete visible[field]
  return visible
}

function assertRequired(table: ScopedEntityKey, candidate: Record<string, unknown>) {
  const missing = requiredFields[table].filter((field) => !Object.hasOwn(candidate, field))
  if (missing.length) {
    throw new EntityWriteException(`Missing required field(s): ${missing.join(', ')}.`)
  }
}

export interface EntityWriteOptions {
  /** The company's canonical working-day set, read once by the caller. */
  companyWorkingDays: Weekday[]
}

/** One entity row checked before field validation: the row, its hidden fields and the field view. */
export interface EntityWriteDraft {
  candidate: Record<string, unknown>
  hidden: readonly string[]
  /** What field validation reads: the row without the fields the caller cannot see. */
  visible: Record<string, unknown>
}

/**
 * Checks one complete entity row for a typed write before field validation, against the current
 * transaction projection. `RowValidationService.validateRow` then checks the draft's `visible`
 * row and `completeEntityWrite` finishes it.
 */
export function beginEntityWrite<K extends ScopedEntityKey>(
  table: K,
  row: Record<string, unknown>,
  stored: AppData[K][number] | undefined,
  accessGrant: PlanningAccessGrant
): EntityWriteDraft {
  const existing = stored && asRecord(stored)
  if (!isEntityId(row.id)) {
    throw new EntityWriteException(
      'id must be 1–128 URL-safe characters, begin with a letter or number, and contain only letters, numbers, dot, underscore, tilde, colon or hyphen.'
    )
  }
  if (typeof row.companyId !== 'string' || row.companyId.length === 0) {
    throw new EntityWriteException('A string companyId is required.')
  }
  if (existing && existing.companyId !== row.companyId) {
    throw new EntityWriteException('Not found.')
  }
  const hidden = listHiddenFields(table, accessGrant, existing)
  for (const [field, value] of Object.entries(row)) {
    if (value !== undefined || hidden.includes(field)) continue
    reject(field, 'cannot be undefined')
  }
  const candidate = { ...row }
  pinHiddenFields(table, candidate, existing, accessGrant)
  assertRequired(table, candidate)
  return {
    candidate,
    hidden,
    visible: buildValidationView(table, candidate, existing, accessGrant),
  }
}

/** The entity write's refusal for a field validation error; any other error is returned as it is. */
export function toEntityWriteError(error: unknown): unknown {
  if (error instanceof errors.E_VALIDATION_ERROR) {
    const first = error.messages[0]
    if (typeof first?.message === 'string') return new EntityWriteException(first.message)
  }
  return error
}

/**
 * Completes one entity row for a typed write from its draft and the validated field view, stamping
 * its revision from `now`, the caller's clock reading in epoch milliseconds.
 */
export function completeEntityWrite<K extends ScopedEntityKey>(
  table: K,
  row: Record<string, unknown>,
  stored: AppData[K][number] | undefined,
  state: AppData,
  accessGrant: PlanningAccessGrant,
  options: EntityWriteOptions,
  draft: EntityWriteDraft,
  validated: AppData[K][number],
  now: number
): AppData[K][number] {
  const existing = stored && asRecord(stored)
  // The validated row keeps what the caller cannot see as stored; `candidate` is its field view.
  for (const field of draft.hidden) {
    if (Object.hasOwn(draft.candidate, field)) asRecord(validated)[field] = draft.candidate[field]
  }
  const candidate = asRecord(validated)
  if (isLifecycleEntityKey(table)) assertLifecycleUnchanged(row, candidate, existing)
  FIELD_RULES[table]?.(row, candidate, existing, accessGrant)
  for (const field of ['name', 'jobTitle', 'codeName', 'note', 'task'] as const) {
    if (typeof candidate[field] === 'string') {
      candidate[field] = cleanText(candidate[field] as string, { multiline: field === 'note' })
    }
  }
  normalizeValidWrite({
    table,
    candidate,
    restrictedPrivateRow: isPrivateRowRestricted(table, accessGrant, existing),
  })
  // `table` is the key `validated` and `stored` were read for; the compiler cannot relate a
  // generic key to the table-keyed union, so name the pairing once here.
  const write = { table, row: validated, existing: stored } as EntityWrite
  assertEntityDomain(write, state, options.companyWorkingDays)
  fillNullableFields(table, candidate)
  const revision = createServerRevision(stored?.updatedAt, now)
  return { ...validated, createdAt: stored?.createdAt ?? revision, updatedAt: revision }
}
