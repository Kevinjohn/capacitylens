import type { PlanningIntent } from '@/api/planningContracts'
import { isAllocationAttributionAllowed } from '@capacitylens/shared/lib/integrity'
import {
  buildExternalCapacityDefaults,
  buildPlaceholderCapacityDefaults,
} from '@capacitylens/shared/types/entities'
import { writableFields } from '@capacitylens/shared/types/entityFields'
import type { WritableField } from '@capacitylens/shared/types/entityFields'
import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import { isInCompany } from '@capacitylens/shared/domain/companyBoundary'
import type {
  Company,
  Activity,
  Allocation,
  AppData,
  AppDataKey,
  Client,
  Closure,
  Discipline,
  Phase,
  Project,
  Resource,
  TimeOff,
} from '@capacitylens/shared/types/entities'
import { NEUTRAL_COLOR } from '@capacitylens/shared/lib/color'
import type { Draft, Patch } from '@/lib/entityDrafts'

export interface PlanningIntentRequest {
  intent: PlanningIntent
  /** The edited row's `updatedAt` when its form opened; the server refuses a row that has moved on. */
  expectedUpdatedAt?: string
  /** The change cannot be undone and ends the page's history. */
  endsHistory?: true
}

interface IntentScope {
  data: AppData
  companyId: string
}

interface CreateIntentScope extends IntentScope {
  args: { id: string }
}

interface UpdateIntentScope<Row> extends IntentScope {
  original: Row
  args: { id: string; changes: object }
}

const equal = (left: unknown, right: unknown): boolean => {
  if (Object.is(left, right)) return true
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, index) => equal(value, right[index]))
  }
  return false
}

type OwnedRow<K extends AppDataKey> = K extends 'companies' ? Company : AppData[K][number]

function getOwnedRow<K extends AppDataKey>(
  data: AppData,
  key: K,
  companyId: string,
  id: string
): OwnedRow<K> | undefined {
  if (key === 'companies') {
    return data.companies.find((row) => row.id === id) as OwnedRow<K> | undefined
  }
  return data[key].find(
    (row) => 'companyId' in row && isInCompany(row, companyId) && row.id === id
  ) as OwnedRow<K> | undefined
}

/** Fields fixed when a row is created, which no update intent carries. */
const IMMUTABLE_FIELDS: { [K in AppDataKey]?: readonly WritableField<K>[] } = {
  companies: ['language'],
  resources: ['kind'],
  clients: ['builtin'],
}

/** The fields an update intent may change: the shared writable fields, less the immutable ones. */
function listUpdatableFields(table: AppDataKey): readonly string[] {
  const writable: readonly string[] = writableFields(table)
  const immutable: readonly string[] = IMMUTABLE_FIELDS[table] ?? []
  return writable.filter((field) => !immutable.includes(field))
}

/** The fields of a table that store an empty value as `null`. */
const listNullableFields = (table: AppDataKey): readonly string[] =>
  Object.keys(NULLABLE_FIELDS[table])

function hasCompany(data: AppData, companyId: string): boolean {
  return data.companies.some((company) => company.id === companyId)
}

function diffFields(
  original: object,
  requested: object,
  fields: readonly string[],
  nullable: readonly string[] = []
): { changes: Record<string, unknown> } | null {
  const changes: Record<string, unknown> = {}
  for (const field of fields) {
    if (!Object.hasOwn(requested, field)) continue
    const rawValue = Reflect.get(requested, field) as unknown
    const value = rawValue === undefined && nullable.includes(field) ? null : rawValue
    const originalValue = Reflect.get(original, field) as unknown
    if (equal(originalValue, value)) continue
    changes[field] = value
  }
  return Object.keys(changes).length === 0 ? null : { changes }
}

/** Build an explicit allocation creation intent. */
export function buildAllocationCreate(
  context: CreateIntentScope & { args: { id: string; fields: Draft<Allocation> } }
): PlanningIntentRequest | null {
  const { data, companyId, args } = context
  if (!hasCompany(data, companyId)) return null
  const activity = data.activities.find(
    (row) => isInCompany(row, companyId) && row.id === args.fields.activityId
  )
  if (!activity) return null
  const allocation = {
    id: args.id,
    resourceId: args.fields.resourceId,
    activityId: args.fields.activityId,
    projectId: isAllocationAttributionAllowed(activity.kind)
      ? (args.fields.projectId ?? null)
      : null,
    startDate: args.fields.startDate,
    endDate: args.fields.endDate,
    hoursPerDay: args.fields.hoursPerDay,
    status: args.fields.status,
    note: args.fields.note ?? null,
    task: args.fields.task ?? null,
    ignoreWorkingDays: args.fields.ignoreWorkingDays ?? null,
  }
  return {
    intent: { operation: 'allocation.create', allocation },
  }
}

/** Use source duplication for unchanged copies, retaining deliberate edits through explicit creation. */
export function buildAllocationDuplicate(
  context: IntentScope & {
    original: Allocation
    args: { sourceId: string; id: string; fields: Draft<Allocation> }
  }
): PlanningIntentRequest | null {
  const { data, companyId, original, args } = context
  if (
    original.id !== args.sourceId ||
    !isInCompany(original, companyId) ||
    !getOwnedRow(data, 'allocations', companyId, args.sourceId)
  ) {
    return null
  }
  const intentRequest = buildAllocationCreate({ data, companyId, args })
  if (!intentRequest || intentRequest.intent.operation !== 'allocation.create') return null
  const created = intentRequest.intent.allocation
  const copyFields = [
    'resourceId',
    'activityId',
    'projectId',
    'hoursPerDay',
    'status',
    'note',
    'task',
  ] as const
  const sameSource =
    copyFields.every((field) => equal(created[field] ?? null, original[field] ?? null)) &&
    Boolean(created.ignoreWorkingDays) === Boolean(original.ignoreWorkingDays)
  if (!sameSource) return intentRequest
  return {
    ...intentRequest,
    intent: {
      operation: 'allocation.duplicate',
      sourceAllocationId: args.sourceId,
      occurrence: { id: args.id, startDate: args.fields.startDate, endDate: args.fields.endDate },
    },
  }
}

/** Build an allocation patch against the captured draft basis. */
export function buildAllocationUpdate(
  context: UpdateIntentScope<Allocation> & { args: { id: string; changes: Patch<Allocation> } }
): PlanningIntentRequest | null {
  const { data, companyId, original, args } = context
  const current = getOwnedRow(data, 'allocations', companyId, args.id)
  if (!current || original.id !== args.id || !isInCompany(original, companyId)) return null
  const diff = diffFields(
    original,
    args.changes,
    listUpdatableFields('allocations'),
    listNullableFields('allocations')
  )
  if (!diff) return null
  const changes = { ...diff.changes }
  const activityId = changes.activityId ?? current.activityId
  if (Object.hasOwn(changes, 'activityId') || Object.hasOwn(changes, 'projectId')) {
    const activity = data.activities.find(
      (row) => isInCompany(row, companyId) && row.id === activityId
    )
    // An activity missing from this cache is still sent, so the server's refusal stays visible.
    if (
      activity &&
      !isAllocationAttributionAllowed(activity.kind) &&
      (changes.projectId ?? current.projectId) !== null
    ) {
      changes.projectId = null
    }
  }
  return {
    intent: {
      operation: 'allocation.update',
      id: args.id,
      changes,
    },
  }
}

/** Build an explicit time-off creation intent. */
export function buildTimeOffCreate(
  context: CreateIntentScope & { args: { id: string; fields: Draft<TimeOff> } }
): PlanningIntentRequest | null {
  const { data, companyId, args } = context
  if (
    !hasCompany(data, companyId) ||
    !data.resources.some(
      (resource) => isInCompany(resource, companyId) && resource.id === args.fields.resourceId
    )
  ) {
    return null
  }
  const timeOff = {
    id: args.id,
    resourceId: args.fields.resourceId,
    startDate: args.fields.startDate,
    endDate: args.fields.endDate,
    type: args.fields.type,
    ...(Object.hasOwn(args.fields, 'note') ? { note: args.fields.note ?? null } : {}),
  }
  return {
    intent: { operation: 'timeOff.create', timeOff },
  }
}

/** Build a time-off patch against the captured draft basis. */
export function buildTimeOffUpdate(
  context: UpdateIntentScope<TimeOff> & { args: { id: string; changes: Patch<TimeOff> } }
): PlanningIntentRequest | null {
  const { data, companyId, original, args } = context
  const current = getOwnedRow(data, 'timeOff', companyId, args.id)
  if (!current || original.id !== args.id || !isInCompany(original, companyId)) return null
  const diff = diffFields(
    original,
    args.changes,
    listUpdatableFields('timeOff'),
    listNullableFields('timeOff')
  )
  if (!diff) return null
  return {
    intent: {
      operation: 'timeOff.update',
      id: args.id,
      changes: diff.changes,
    },
  }
}

/** Build an explicit company-closure creation intent. */
export function buildClosureCreate(
  context: CreateIntentScope & { args: { fields: Draft<Closure> } }
): PlanningIntentRequest | null {
  const { data, companyId, args } = context
  if (!hasCompany(data, companyId)) return null
  return {
    intent: {
      operation: 'closure.create',
      id: args.id,
      fields: {
        name: args.fields.name,
        startDate: args.fields.startDate,
        endDate: args.fields.endDate,
      },
    },
  }
}

/** Build a company-closure patch against the captured draft basis. */
export function buildClosureUpdate(
  context: UpdateIntentScope<Closure> & { args: { id: string; changes: Patch<Closure> } }
): PlanningIntentRequest | null {
  const { data, companyId, original, args } = context
  const current = getOwnedRow(data, 'closures', companyId, args.id)
  if (!current || original.id !== args.id || !isInCompany(original, companyId)) return null
  const diff = diffFields(
    original,
    args.changes,
    listUpdatableFields('closures'),
    listNullableFields('closures')
  )
  if (!diff) return null
  return {
    intent: {
      operation: 'closure.update',
      id: args.id,
      changes: diff.changes,
    },
  }
}

/** Build an explicit resource creation intent with normalised kind-specific fields. */
export function buildResourceCreate(
  context: CreateIntentScope & { args: { id: string; fields: Draft<Resource> } }
): PlanningIntentRequest | null {
  const { data, companyId, args } = context
  if (!hasCompany(data, companyId)) return null
  const input = args.fields
  const kindDefaults =
    input.kind === 'external' ? buildExternalCapacityDefaults() : buildPlaceholderCapacityDefaults()
  const externalDefaults = buildExternalCapacityDefaults()
  const fields = {
    kind: input.kind,
    name: input.name ?? null,
    jobTitle: input.jobTitle,
    avatarUrl: input.avatarUrl ?? null,
    disciplineId: input.disciplineId ?? null,
    employmentType:
      input.kind === 'external' ? externalDefaults.employmentType : input.employmentType,
    engagement: input.kind === 'external' ? 'studio' : (input.engagement ?? 'studio'),
    workingHoursPerDay:
      input.kind === 'external' ? externalDefaults.workingHoursPerDay : input.workingHoursPerDay,
    workingDays: input.kind === 'external' ? kindDefaults.workingDays : input.workingDays,
    halfDays: input.kind === 'external' ? kindDefaults.halfDays : input.halfDays,
    projectId: input.kind === 'external' ? null : (input.projectId ?? null),
    color: input.kind === 'external' ? NEUTRAL_COLOR : input.color,
    isFavourite: input.isFavourite ?? null,
    firstAvailableDate: input.kind === 'person' ? (input.firstAvailableDate ?? null) : null,
    lastAvailableDate: input.kind === 'person' ? (input.lastAvailableDate ?? null) : null,
  }
  return {
    intent: { operation: 'resource.create', id: args.id, fields },
  }
}

/** Build a resource patch against the captured draft basis; a resource's kind is fixed at creation. */
export function buildResourceUpdate(
  context: UpdateIntentScope<Resource> & { args: { id: string; changes: Patch<Resource> } }
): PlanningIntentRequest | null {
  const { data, companyId, original, args } = context
  const current = getOwnedRow(data, 'resources', companyId, args.id)
  if (!current || original.id !== args.id || !isInCompany(original, companyId)) return null
  const diff = diffFields(
    original,
    args.changes,
    listUpdatableFields('resources'),
    listNullableFields('resources')
  )
  if (!diff) return null
  return {
    intent: {
      operation: 'resource.update',
      id: args.id,
      changes: diff.changes,
    },
  }
}

type CatalogueCreateFields =
  | {
      entity: 'clients'
      fields: Pick<Client, 'name' | 'color'> & Partial<Pick<Client, 'isPrivate' | 'codeName'>>
    }
  | {
      entity: 'projects'
      fields: Pick<Project, 'name' | 'color' | 'clientId'> &
        Partial<Pick<Project, 'isPrivate' | 'codeName'>>
    }
  | { entity: 'phases'; fields: Pick<Phase, 'name' | 'projectId'> }
  | {
      entity: 'activities'
      fields: Pick<Activity, 'name' | 'kind'> & Partial<Pick<Activity, 'projectId' | 'phaseId'>>
    }
  | {
      entity: 'disciplines'
      fields: Pick<Discipline, 'name'> & Partial<Pick<Discipline, 'color'>>
    }

/** Build an explicit catalogue creation intent, preserving supplied links for validation. */
export function buildCatalogueCreate(
  context: CreateIntentScope & { args: { id: string } & CatalogueCreateFields }
): PlanningIntentRequest | null {
  const { data, companyId, args } = context
  if (!hasCompany(data, companyId)) return null
  let entity: Extract<PlanningIntent, { operation: 'catalogue.create' }>['entity']
  switch (args.entity) {
    case 'clients':
      entity = {
        entity: 'clients',
        id: args.id,
        fields: {
          name: args.fields.name,
          color: args.fields.color,
          isPrivate: args.fields.isPrivate ?? null,
          codeName: args.fields.codeName ?? null,
        },
      }
      break
    case 'projects':
      entity = {
        entity: 'projects',
        id: args.id,
        fields: {
          ...args.fields,
          isPrivate: args.fields.isPrivate ?? null,
          codeName: args.fields.codeName ?? null,
        },
      }
      break
    case 'phases':
      entity = { entity: 'phases', id: args.id, fields: args.fields }
      break
    case 'activities': {
      entity = {
        entity: 'activities',
        id: args.id,
        fields: {
          name: args.fields.name,
          kind: args.fields.kind,
          projectId: args.fields.projectId ?? null,
          phaseId: args.fields.phaseId ?? null,
        },
      }
      break
    }
    case 'disciplines':
      entity = {
        entity: 'disciplines',
        id: args.id,
        fields: { name: args.fields.name, color: args.fields.color ?? null },
      }
      break
  }
  return {
    intent: { operation: 'catalogue.create', entity },
  }
}

type CatalogueRow = Client | Project | Phase | Activity | Discipline
type CatalogueChanges =
  | { entity: 'clients'; id: string; changes: Patch<Client> }
  | { entity: 'projects'; id: string; changes: Patch<Project> }
  | { entity: 'phases'; id: string; changes: Patch<Phase> }
  | { entity: 'activities'; id: string; changes: Patch<Activity> }
  | { entity: 'disciplines'; id: string; changes: Patch<Discipline> }

/** Build a catalogue patch against its captured draft basis. */
export function buildCatalogueUpdate(
  context: IntentScope & { original: CatalogueRow; args: CatalogueChanges }
): PlanningIntentRequest | null {
  const { data, companyId, original, args } = context
  const key = args.entity
  const current = getOwnedRow(data, key, companyId, args.id)
  if (!current || original.id !== args.id || !isInCompany(original, companyId)) return null
  const requested = { ...args.changes }
  if (key === 'activities') {
    const requestedKind = args.changes.kind
    const currentActivity = data.activities.find(
      (row) => isInCompany(row, companyId) && row.id === args.id
    )
    if (!currentActivity) return null
    const effectiveKind = requestedKind ?? currentActivity.kind
    if (effectiveKind !== 'project') {
      Object.assign(requested, { projectId: null, phaseId: null })
    }
  }
  const diff = diffFields(original, requested, listUpdatableFields(key), listNullableFields(key))
  if (!diff) return null
  if (
    (key === 'clients' || key === 'projects') &&
    Object.hasOwn(args.changes, 'isPrivate') &&
    isPublic(Reflect.get(original, 'isPrivate')) &&
    isPublic(Reflect.get(args.changes, 'isPrivate'))
  ) {
    delete diff.changes.isPrivate
    if (Object.keys(diff.changes).length === 0) return null
  }
  const entity = { entity: key, id: args.id, changes: diff.changes }
  return {
    intent: { operation: 'catalogue.update', entity },
  }
}

function isPublic(value: unknown): boolean {
  return value === null || value === false || value === undefined
}

/** The company fields a settings change may name; the language is fixed when the company is created. */
type SettingsFields = Pick<Company, Exclude<WritableField<'companies'>, 'language'>>

/** Build a field-limited company settings patch. */
export function buildSettingsUpdate(
  context: IntentScope & { original: Company; args: Pick<Patch<Company>, keyof SettingsFields> }
): PlanningIntentRequest | null {
  const { data, companyId, original, args } = context
  const current = data.companies.find((company) => company.id === companyId)
  if (!current || original.id !== companyId) return null
  const fields = listUpdatableFields('companies').filter((field) => Object.hasOwn(args, field))
  const diff = diffFields(original, args, fields, listNullableFields('companies'))
  if (!diff) return null
  return {
    intent: { operation: 'settings.update', changes: diff.changes },
  }
}
