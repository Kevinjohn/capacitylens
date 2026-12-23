import {
  INTERNAL_CLIENT_COLOR,
  INTERNAL_CLIENT_NAME,
} from '@capacitylens/shared/data/internalClient'
import {
  inspectLifecycleAncestry,
  type LifecycleAncestryRow,
} from '@capacitylens/shared/domain/lifecycle'
import {
  assertDateRange,
  assertResourceExists,
  validateResourceAvailabilityPair,
} from '@capacitylens/shared/domain/mutations'
import { assertAllocationRefs, assertScopedRefs } from '#services/planning/assertions/refs'
import {
  assertActivityProjectAllowsDependents,
  assertResourceProjectAllowsDependents,
} from '#services/planning/assertions/dependents'
import { assertAllocationPlacement } from '@capacitylens/shared/domain/placement'
import type { AppData, ScopedEntityKey, Weekday } from '@capacitylens/shared/types/entities'
import { asRecord } from '#services/planning/writer'
import { getWeekday } from '@capacitylens/shared/lib/dateMath'
import {
  resolveEffectiveWorkingWeek,
  hasEffectiveWeekDay,
} from '@capacitylens/shared/lib/workingWeek'
import { isUnavailable } from '@capacitylens/shared/lib/capacity'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'
import EntityWriteException from '#exceptions/entity_write_exception'

/** One prepared row of a table and the stored row it replaces, if any. */
export type EntityWrite = {
  [K in ScopedEntityKey]: EntityWriteOf<K>
}[ScopedEntityKey]

/** One prepared row of the named table and the stored row it replaces, if any. */
interface EntityWriteOf<K extends ScopedEntityKey> {
  table: K
  row: AppData[K][number]
  existing: AppData[K][number] | undefined
}

/** One table's relational and lifecycle rules for a prepared row. */
type DomainRule<K extends ScopedEntityKey> = (
  write: EntityWriteOf<K>,
  state: AppData,
  companyWorkingDays: Weekday[]
) => void

/** The row's references to other company rows must resolve, as a whole row. */
function assertRowRefs(write: EntityWrite, state: AppData) {
  const row = asRecord(write.row)
  const existing = write.existing && asRecord(write.existing)
  assertScopedRefs({
    data: state,
    companyId: String(row.companyId),
    key: write.table,
    record: row,
    existing,
    fullRow: true,
  })
}

/**
 * The built-in Internal client stays active, unchanged and unique, and only the server creates it.
 * Every other client passes.
 */
function assertBuiltinClient({ row, existing }: EntityWriteOf<'clients'>, state: AppData) {
  if (row.builtin !== true && existing?.builtin !== true) return
  if (
    row.builtin === true &&
    [row.archivedAt, existing?.archivedAt].some((at) => typeof at === 'string')
  ) {
    throw new EntityWriteException('The built-in Internal client must remain active.')
  }
  if (existing?.builtin === true) {
    throw new EntityWriteException('The built-in Internal client cannot be modified.')
  }
  // Only the written row is built in from here on.
  if (!existing) {
    throw new EntityWriteException('The built-in Internal client is managed by the server.')
  }
  if (row.name !== INTERNAL_CLIENT_NAME || row.color !== INTERNAL_CLIENT_COLOR) {
    throw new EntityWriteException('The built-in Internal client has a fixed name and colour.')
  }
  if (
    state.clients.some(
      (client) =>
        client.companyId === row.companyId && client.id !== row.id && client.builtin === true
    )
  ) {
    throw new EntityWriteException('This company already has its built-in Internal client.')
  }
}

/** Each table's relational and lifecycle rules, after the row's ancestry is checked. */
const DOMAIN_RULES: { [K in ScopedEntityKey]: DomainRule<K> } = {
  clients: assertBuiltinClient,
  disciplines: () => {},
  projects: (write, state) => assertRowRefs(write, state),
  phases: (write, state) => {
    assertRowRefs(write, state)
    const { row, existing } = write
    if (
      existing &&
      existing.projectId !== row.projectId &&
      state.activities.some(
        (activity) =>
          activity.companyId === row.companyId &&
          activity.phaseId === row.id &&
          activity.projectId !== row.projectId
      )
    ) {
      throw new EntityWriteException('A phase with activities cannot move to a different project.')
    }
  },
  activities: (write, state) => {
    assertRowRefs(write, state)
    assertActivityProjectAllowsDependents({
      data: state,
      companyId: write.row.companyId,
      activityId: write.row.id,
      merged: write.row,
      existing: write.existing,
    })
  },
  resources: (write, state) => {
    assertRowRefs(write, state)
    const { row: resource, existing } = write
    assertResourceProjectAllowsDependents({
      data: state,
      companyId: resource.companyId,
      resourceId: resource.id,
      merged: resource,
      existing,
    })
    // A reversed pair never reaches here: a person's is refused with the row's fields, and
    // no other kind may supply dates while stored rows hold an ordered pair.
    if (
      !validateResourceAvailabilityPair(
        resource.firstAvailableDate ?? undefined,
        resource.lastAvailableDate ?? undefined
      ).ok
    ) {
      throw new EntityWriteException(
        'Availability dates must be valid calendar dates (YYYY-MM-DD).'
      )
    }
  },
  allocations: ({ row: allocation, existing }, state, companyWorkingDays) => {
    assertAllocationRefs({
      data: state,
      companyId: allocation.companyId,
      resourceId: allocation.resourceId,
      activityId: allocation.activityId,
      hoursPerDay: allocation.hoursPerDay,
      projectId: allocation.projectId ?? undefined,
      existing,
    })
    assertDateRange(allocation.startDate, allocation.endDate)
    const resource = state.resources.find((item) => item.id === allocation.resourceId)
    if (resource) {
      assertAllocationPlacement({ allocation, existing, resource, companyWorkingDays })
    }
  },
  timeOff: ({ row: timeOff, existing }, state) => {
    assertResourceExists({
      data: state,
      companyId: timeOff.companyId,
      resourceId: timeOff.resourceId,
      existing,
    })
    assertDateRange(timeOff.startDate, timeOff.endDate)
  },
  closures: ({ row }) => assertDateRange(row.startDate, row.endDate),
}

/** Enforce relational and lifecycle rules against the transaction's evolving projection. */
export function assertEntityDomain(
  write: EntityWrite,
  state: AppData,
  companyWorkingDays: Weekday[]
) {
  // Every lifecycle child names its parents by id fields, which the shared walk reads by name.
  const ancestry = inspectLifecycleAncestry(
    write.table,
    asRecord(write.row) as LifecycleAncestryRow,
    (parentTable, parentId) => {
      const rows: readonly { id: string }[] = state[parentTable]
      return rows.find((parent) => parent.id === parentId) as LifecycleAncestryRow | undefined
    }
  )
  if (ancestry.kind === 'hidden') {
    throw new EntityWriteException(
      'Records beneath an archived ancestor cannot be changed through generic endpoints.'
    )
  }
  // The table names the rule, and the rule takes that table's write.
  const rule = DOMAIN_RULES[write.table] as DomainRule<ScopedEntityKey>
  rule(write, state, companyWorkingDays)
}

/**
 * A new allocation, or one dragged to another resource without the working-day override, must start
 * on a working day of that resource's effective week. This guards the act of placing a booking, not
 * the stored row: edits, restores and later repeat occurrences skip it.
 */
export function assertAllocationStartsOnWorkingDay(
  row: Record<string, unknown>,
  existing: Record<string, unknown> | undefined,
  data: Pick<AppData, 'resources'>,
  companyWorkingDays: Weekday[]
) {
  if (existing && (existing.resourceId === row.resourceId || row.ignoreWorkingDays === true)) {
    return
  }
  const resource = data.resources.find((item) => item.id === String(row.resourceId))
  if (!resource || typeof row.startDate !== 'string') return
  const effectiveWeek = resolveEffectiveWorkingWeek(resource, companyWorkingDays)
  if (!hasEffectiveWeekDay(effectiveWeek, getWeekday(row.startDate))) {
    throw new ValidationRefusalException('The allocation must start on a working day.')
  }
}

/**
 * A new allocation, or one dragged to another resource, must not start on that resource's time off or
 * a company closure. Ignore working days never bypasses this; the writes that skip the working-day
 * check skip it too.
 */
export function assertAllocationStartIsAvailable(
  row: Record<string, unknown>,
  existing: Record<string, unknown> | undefined,
  data: Pick<AppData, 'resources' | 'timeOff' | 'closures'>,
  companyId: string
) {
  if (existing && existing.resourceId === row.resourceId) return
  const resource = data.resources.find((item) => item.id === String(row.resourceId))
  if (!resource || typeof row.startDate !== 'string') return
  const unavailable = isUnavailable({
    resource,
    date: row.startDate,
    timeOff: data.timeOff.filter((entry) => entry.companyId === companyId),
    closures: data.closures.filter((closure) => closure.companyId === companyId),
  })
  if (unavailable) {
    throw new ValidationRefusalException(
      "The allocation cannot start during this person's time off or a company closure."
    )
  }
}
