import { validateDateRange } from '../lib/integrity.js'
import { isExternalResource } from '../types/entities.js'
import type {
  AppData,
  AppDataKey,
  ID,
  ISODate,
  Resource,
  ScopedEntity,
  ScopedEntityKey,
  TimeOff,
} from '../types/entities.js'
import { isInCompany } from './companyBoundary.js'
import { throwDomainError } from './errors.js'
import { inspectLifecycleAncestry, resolveLifecycleStatus } from './lifecycle.js'
import type { LifecycleAncestryRow } from './lifecycle.js'

interface GetOwnedOptions<K extends ScopedEntityKey> {
  data: AppData
  companyId: ID
  key: K
  id: ID
}

interface AssertResourceExistsOptions {
  data: AppData
  companyId: ID
  resourceId: ID
  existing?: Pick<TimeOff, 'resourceId'> | undefined
}

/** Require the target row to belong to companyId before an update or delete.
 * Returns null for a stale id so callers can preserve the no-op contract; otherwise returns the owned row.
 * @throws DomainError for a cross-company row; nothing may be changed. */
export function getOwned<K extends ScopedEntityKey>({
  data,
  companyId,
  key,
  id,
}: GetOwnedOptions<K>): AppData[K][number] | null {
  const row = (data[key] as ScopedEntity[]).find((entity) => entity.id === id)
  if (!row) return null
  if (!isInCompany(row, companyId)) {
    throwDomainError('E_RECORD_WRONG_COMPANY', 'That record does not belong to the active company.')
  }
  return row as AppData[K][number]
}

/** Reject absent, malformed, reversed or overlong scheduled ranges.
 * @throws DomainError; callers must not persist the invalid range. */
export function assertDateRange(startDate?: ISODate, endDate?: ISODate): void {
  const validation = validateDateRange(startDate, endDate)
  if (validation.ok) return
  const code = validation.codes[0]
  const message = validation.errors[0]
  if (code === undefined || message === undefined) {
    throw new Error('Invalid validation result must include a code and message.')
  }
  throwDomainError(code, message)
}

function resolveRow(
  data: AppData,
  table: AppDataKey,
  id: ID
): (Record<string, unknown> & { id: ID }) | undefined {
  return (data[table] as unknown as (Record<string, unknown> & { id: ID })[]).find(
    (row) => row.id === id
  )
}

/** Require a same-company, capacity-tracked resource for time off; a changed reference must also be active.
 * @throws DomainError; callers must not persist the reference. */
export function assertResourceExists({
  data,
  companyId,
  resourceId,
  existing,
}: AssertResourceExistsOptions): void {
  const found = resolveRow(data, 'resources', resourceId) as Resource | undefined
  const resource = found && isInCompany(found, companyId) ? found : undefined
  if (!resource) {
    throwDomainError(
      'E_TIME_OFF_RESOURCE_INVALID',
      'Time off must reference an existing resource in this company.'
    )
  }
  const active =
    resolveLifecycleStatus(resource) === 'active' &&
    inspectLifecycleAncestry(
      'resources',
      resource as unknown as LifecycleAncestryRow,
      (parentTable, id) => resolveRow(data, parentTable, id)
    ).kind === 'visible'
  if (existing?.resourceId !== resourceId && !active) {
    throwDomainError(
      'E_TIME_OFF_RESOURCE_INACTIVE',
      'Time off must reference an active resource in this company.'
    )
  }
  if (isExternalResource(resource)) {
    throwDomainError(
      'E_TIME_OFF_EXTERNAL_RESOURCE',
      'Time off can’t be recorded for an external party.'
    )
  }
}

export {
  assertAllocationWithinResourceAvailability,
  validateResourceAvailabilityPair,
  type ResourceAvailabilityInput,
} from './resourceAvailability.js'
