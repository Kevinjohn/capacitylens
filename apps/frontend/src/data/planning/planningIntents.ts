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
  Activity,
  Allocation,
  AppData,
  AppDataKey,
  Client,
  Closure,
  Company,
  Discipline,
  ID,
  Phase,
  Project,
  Resource,
  ScopedEntityKey,
  TimeOff,
} from '@capacitylens/shared/types/entities'
import { NEUTRAL_COLOR } from '@capacitylens/shared/lib/color'
import type { Draft, Patch } from '@/lib/entityDrafts'

export interface PlanningIntentRequest {
  intent: PlanningIntent
  /** The edited row's `updatedAt` when its form opened; the server refuses a row that has moved on. */
  expectedUpdatedAt?: string
}

/** Each row's `updatedAt` by id, as a group delete names the rows it removes. */
export const listUpdatedAts = (
  rows: ReadonlyArray<{ id: string; updatedAt: string }>
): Record<string, string> => Object.fromEntries(rows.map((row) => [row.id, row.updatedAt]))

/** The rows `allocation.delete` removes: the named one, and with `future` scope every later
 * occurrence of its series, as the server resolves them. */
export function listDeletedAllocations(
  allocations: readonly Allocation[],
  id: ID,
  future: boolean
): Allocation[] {
  const target = allocations.find((allocation) => allocation.id === id)
  if (!target) return []
  if (!future || target.seriesId === null) return [target]
  return allocations.filter(
    (row) =>
      row.id === id || (row.seriesId === target.seriesId && row.startDate >= target.startDate)
  )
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

const IMMUTABLE_FIELDS: { [K in AppDataKey]?: readonly WritableField<K>[] } = {
  companies: ['language'],
  resources: ['kind'],
  clients: ['builtin'],
}

function listUpdatableFields(table: AppDataKey): readonly string[] {
  const immutable: readonly string[] = IMMUTABLE_FIELDS[table] ?? []
  return writableFields(table).filter((field) => !immutable.includes(field))
}

const listNullableFields = (table: AppDataKey): readonly string[] =>
  Object.keys(NULLABLE_FIELDS[table])

const hasCompany = (data: AppData, companyId: string): boolean =>
  data.companies.some((company) => company.id === companyId)

function getOwnedRow<K extends ScopedEntityKey>(
  data: AppData,
  key: K,
  companyId: string,
  id: string
): AppData[K][number] | undefined {
  return data[key].find((row) => isInCompany(row, companyId) && row.id === id)
}

function diffFields(
  original: object,
  requested: object,
  fields: readonly string[],
  nullable: readonly string[] = []
): Record<string, unknown> | null {
  const changes: Record<string, unknown> = {}
  for (const field of fields) {
    if (!Object.hasOwn(requested, field)) continue
    const rawValue = Reflect.get(requested, field) as unknown
    const value = rawValue === undefined && nullable.includes(field) ? null : rawValue
    if (!equal(Reflect.get(original, field), value)) changes[field] = value
  }
  return Object.keys(changes).length === 0 ? null : changes
}

function diffOwnedRow<K extends ScopedEntityKey>(
  key: K,
  { data, companyId, original, args }: UpdateIntentScope<AppData[K][number]>,
  requested: object = args.changes
): { current: AppData[K][number]; changes: Record<string, unknown> } | null {
  const current = getOwnedRow(data, key, companyId, args.id)
  if (!current || original.id !== args.id || !isInCompany(original, companyId)) return null
  const changes = diffFields(original, requested, listUpdatableFields(key), listNullableFields(key))
  return changes ? { current, changes } : null
}

/** Build an explicit allocation creation intent. */
export function buildAllocationCreate({
  data,
  companyId,
  args,
}: CreateIntentScope & {
  args: { id: string; fields: Draft<Allocation> }
}): PlanningIntentRequest | null {
  if (!hasCompany(data, companyId)) return null
  const activity = getOwnedRow(data, 'activities', companyId, args.fields.activityId)
  if (!activity) return null
  return {
    intent: {
      operation: 'allocation.create',
      allocation: {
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
      },
    },
  }
}

const DUPLICATE_FIELDS = [
  'resourceId',
  'activityId',
  'projectId',
  'hoursPerDay',
  'status',
  'note',
  'task',
] as const

/** Use source duplication for unchanged copies, retaining deliberate edits through explicit creation. */
export function buildAllocationDuplicate({
  data,
  companyId,
  original,
  args,
}: IntentScope & {
  original: Allocation
  args: { sourceId: string; id: string; fields: Draft<Allocation> }
}): PlanningIntentRequest | null {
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
  const sameSource =
    DUPLICATE_FIELDS.every((field) => equal(created[field] ?? null, original[field] ?? null)) &&
    Boolean(created.ignoreWorkingDays) === Boolean(original.ignoreWorkingDays)
  if (!sameSource) return intentRequest
  return {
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
  const diff = diffOwnedRow('allocations', context)
  if (!diff) return null
  const { current, changes } = diff
  if (Object.hasOwn(changes, 'activityId') || Object.hasOwn(changes, 'projectId')) {
    const activityId = (changes.activityId ?? current.activityId) as string
    const activity = getOwnedRow(context.data, 'activities', context.companyId, activityId)
    if (
      activity &&
      !isAllocationAttributionAllowed(activity.kind) &&
      (changes.projectId ?? current.projectId) !== null
    ) {
      changes.projectId = null
    }
  }
  return { intent: { operation: 'allocation.update', id: context.args.id, changes } }
}

/** Build an explicit time-off creation intent. */
export function buildTimeOffCreate({
  data,
  companyId,
  args,
}: CreateIntentScope & {
  args: { id: string; fields: Draft<TimeOff> }
}): PlanningIntentRequest | null {
  if (
    !hasCompany(data, companyId) ||
    !getOwnedRow(data, 'resources', companyId, args.fields.resourceId)
  ) {
    return null
  }
  return {
    intent: {
      operation: 'timeOff.create',
      timeOff: {
        id: args.id,
        resourceId: args.fields.resourceId,
        startDate: args.fields.startDate,
        endDate: args.fields.endDate,
        type: args.fields.type,
        ...(Object.hasOwn(args.fields, 'note') ? { note: args.fields.note ?? null } : {}),
      },
    },
  }
}

/** Build a time-off patch against the captured draft basis. */
export function buildTimeOffUpdate(
  context: UpdateIntentScope<TimeOff> & { args: { id: string; changes: Patch<TimeOff> } }
): PlanningIntentRequest | null {
  const diff = diffOwnedRow('timeOff', context)
  return diff
    ? { intent: { operation: 'timeOff.update', id: context.args.id, changes: diff.changes } }
    : null
}

/** Build an explicit company-closure creation intent. */
export function buildClosureCreate({
  data,
  companyId,
  args,
}: CreateIntentScope & { args: { fields: Draft<Closure> } }): PlanningIntentRequest | null {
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
  const diff = diffOwnedRow('closures', context)
  return diff
    ? { intent: { operation: 'closure.update', id: context.args.id, changes: diff.changes } }
    : null
}

/** Build an explicit resource creation intent with normalised kind-specific fields. */
export function buildResourceCreate({
  data,
  companyId,
  args,
}: CreateIntentScope & {
  args: { id: string; fields: Draft<Resource> }
}): PlanningIntentRequest | null {
  if (!hasCompany(data, companyId)) return null
  const input = args.fields
  const isExternal = input.kind === 'external'
  const externalDefaults = buildExternalCapacityDefaults()
  const kindDefaults = isExternal ? externalDefaults : buildPlaceholderCapacityDefaults()
  return {
    intent: {
      operation: 'resource.create',
      id: args.id,
      fields: {
        kind: input.kind,
        name: input.name ?? null,
        jobTitle: input.jobTitle,
        avatarUrl: input.avatarUrl ?? null,
        disciplineId: input.disciplineId ?? null,
        employmentType: isExternal ? externalDefaults.employmentType : input.employmentType,
        engagement: isExternal ? 'studio' : (input.engagement ?? 'studio'),
        workingHoursPerDay: isExternal
          ? externalDefaults.workingHoursPerDay
          : input.workingHoursPerDay,
        workingDays: isExternal ? kindDefaults.workingDays : input.workingDays,
        halfDays: isExternal ? kindDefaults.halfDays : input.halfDays,
        projectId: isExternal ? null : (input.projectId ?? null),
        color: isExternal ? NEUTRAL_COLOR : input.color,
        isFavourite: input.isFavourite ?? null,
        firstAvailableDate: input.kind === 'person' ? (input.firstAvailableDate ?? null) : null,
        lastAvailableDate: input.kind === 'person' ? (input.lastAvailableDate ?? null) : null,
      },
    },
  }
}

/** Build a resource patch against the captured draft basis; a resource's kind is fixed at creation. */
export function buildResourceUpdate(
  context: UpdateIntentScope<Resource> & { args: { id: string; changes: Patch<Resource> } }
): PlanningIntentRequest | null {
  const diff = diffOwnedRow('resources', context)
  return diff
    ? { intent: { operation: 'resource.update', id: context.args.id, changes: diff.changes } }
    : null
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
export function buildCatalogueCreate({
  data,
  companyId,
  args,
}: CreateIntentScope & {
  args: { id: string } & CatalogueCreateFields
}): PlanningIntentRequest | null {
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
    case 'activities':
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
    case 'disciplines':
      entity = {
        entity: 'disciplines',
        id: args.id,
        fields: { name: args.fields.name, color: args.fields.color ?? null },
      }
      break
  }
  return { intent: { operation: 'catalogue.create', entity } }
}

type CatalogueRow = Client | Project | Phase | Activity | Discipline
type CatalogueChanges =
  | { entity: 'clients'; id: string; changes: Patch<Client> }
  | { entity: 'projects'; id: string; changes: Patch<Project> }
  | { entity: 'phases'; id: string; changes: Patch<Phase> }
  | { entity: 'activities'; id: string; changes: Patch<Activity> }
  | { entity: 'disciplines'; id: string; changes: Patch<Discipline> }

const isPublic = (value: unknown): boolean =>
  value === null || value === false || value === undefined

/** Build a catalogue patch against its captured draft basis. */
export function buildCatalogueUpdate({
  data,
  companyId,
  original,
  args,
}: IntentScope & { original: CatalogueRow; args: CatalogueChanges }): PlanningIntentRequest | null {
  const key = args.entity
  const requested: Record<string, unknown> = { ...args.changes }
  if (key === 'activities') {
    const currentActivity = getOwnedRow(data, 'activities', companyId, args.id)
    if (!currentActivity) return null
    if ((args.changes.kind ?? currentActivity.kind) !== 'project') {
      requested.projectId = null
      requested.phaseId = null
    }
  }
  const current = getOwnedRow(data, key, companyId, args.id)
  if (!current || original.id !== args.id || !isInCompany(original, companyId)) return null
  const changes = diffFields(original, requested, listUpdatableFields(key), listNullableFields(key))
  if (!changes) return null
  if (
    (key === 'clients' || key === 'projects') &&
    Object.hasOwn(args.changes, 'isPrivate') &&
    isPublic(Reflect.get(original, 'isPrivate')) &&
    isPublic(Reflect.get(args.changes, 'isPrivate'))
  ) {
    delete changes.isPrivate
    if (Object.keys(changes).length === 0) return null
  }
  return {
    intent: {
      operation: 'catalogue.update',
      entity: { entity: key, id: args.id, changes },
    },
  }
}

type SettingsFields = Pick<Company, Exclude<WritableField<'companies'>, 'language'>>

/** Build a field-limited company settings patch. */
export function buildSettingsUpdate({
  data,
  companyId,
  original,
  args,
}: IntentScope & {
  original: Company
  args: Pick<Patch<Company>, keyof SettingsFields>
}): PlanningIntentRequest | null {
  if (!hasCompany(data, companyId) || original.id !== companyId) return null
  const fields = listUpdatableFields('companies').filter((field) => Object.hasOwn(args, field))
  const changes = diffFields(original, args, fields, listNullableFields('companies'))
  return changes ? { intent: { operation: 'settings.update', changes } } : null
}
