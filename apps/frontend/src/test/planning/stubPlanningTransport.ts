import type {
  PlanningAccess,
  PlanningSessionScope,
  PlanningReadRequest,
  PlanningSnapshot,
  PlanningTransport,
} from '@/data/planning/planningCacheTypes'
import type {
  PlanningExecution,
  PlanningIntent,
  PlanningMutationSuccess,
} from '@/api/planningContracts'
import { isCompanyEmptyOfUserContent } from '@capacitylens/shared/data/internalClient'
import { can } from '@capacitylens/shared/domain/access'
import { resolveCalendarToday } from '@capacitylens/shared/lib/calendarToday'
import {
  APP_DATA_KEYS,
  createEmptyAppData,
  hasHourlyLoad,
} from '@capacitylens/shared/types/entities'
import type {
  Allocation,
  AppData,
  AppDataKey,
  Company,
  ISODate,
  Resource,
} from '@capacitylens/shared/types/entities'
import { PlanningCacheError } from '@/data/planning/planningErrors'
import { reconcileReassignedHours } from '@capacitylens/shared/domain/placement'
import {
  normalizeCompanyWorkingDays,
  resolveEffectiveWorkingWeek,
} from '@capacitylens/shared/lib/workingWeek'
import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import { makePlanningAccess } from './planningAccessFixtures'
import { makeReceipt } from './makeReceipt'

type Row = { id: string; companyId?: string; [key: string]: unknown }
/** Rows a queued write changes in the stub's canonical data, which the next read returns. */
export type PlanningPatch = {
  upserts: Array<
    { [Entity in AppDataKey]: { entity: Entity; row: AppData[Entity][number] } }[AppDataKey]
  >
  removed: Array<{ entity: AppDataKey; id: string }>
}
type Response =
  PlanningMutationSuccess | ((execution: PlanningExecution) => PlanningMutationSuccess)
type Queued =
  | {
      kind: 'response'
      response: Response
      data?: AppData
      changed?: (execution: PlanningExecution) => PlanningPatch
    }
  | { kind: 'error'; error: unknown }

/** The rows that differ between two reads of one company, in the receipt's shape. */
function diffRows(before: AppData, after: AppData): PlanningMutationSuccess['changes'] {
  const changes: PlanningPatch = { upserts: [], removed: [] }
  for (const entity of APP_DATA_KEYS) {
    const previous = new Map<string, unknown>(before[entity].map((row) => [row.id, row]))
    const current = new Set(after[entity].map((row) => row.id))
    for (const row of after[entity]) {
      if (JSON.stringify(previous.get(row.id)) !== JSON.stringify(row)) {
        changes.upserts.push({ entity, row } as PlanningPatch['upserts'][number])
      }
    }
    for (const row of before[entity]) {
      if (!current.has(row.id)) changes.removed.push({ entity, id: row.id })
    }
  }
  return changes
}

/** The one row an update, delete or lifecycle change names, whose timestamp the server compares. */
function findTarget(
  intent: PlanningIntent,
  companyId: string
): { entity: AppDataKey; id: string } | null {
  switch (intent.operation) {
    case 'allocation.update':
    case 'allocation.reassign':
    case 'allocation.delete':
      return { entity: 'allocations', id: intent.id }
    case 'timeOff.update':
    case 'timeOff.delete':
      return { entity: 'timeOff', id: intent.id }
    case 'closure.update':
    case 'closure.delete':
      return { entity: 'closures', id: intent.id }
    case 'resource.update':
    case 'resource.archive':
    case 'resource.restore':
      return { entity: 'resources', id: intent.id }
    case 'catalogue.update':
    case 'catalogue.archive':
    case 'catalogue.restore':
    case 'catalogue.delete':
      return { entity: intent.entity.entity, id: intent.entity.id }
    case 'settings.update':
      return { entity: 'companies', id: companyId }
    case 'allocation.create':
    case 'allocation.createGroup':
    case 'allocation.deleteGroup':
    case 'allocation.duplicate':
    case 'allocation.restoreGroup':
    case 'catalogue.create':
    case 'closure.create':
    case 'resource.create':
    case 'timeOff.create':
    case 'timeOff.deleteGroup':
    case 'timeOff.repeat':
    case 'timeOff.restoreGroup':
      return null
  }
}

/** A controlled response source for frontend tests; scheduling and validation belong to the server. */
export class StubPlanningTransport implements PlanningTransport {
  readonly calls: PlanningIntent[] = []
  #data = createEmptyAppData()
  #access = makePlanningAccess()
  #today: ISODate | null = null
  #initialScheduleDate: ISODate | null = null
  /** Every read, in order, with the revision it named. */
  readonly reads: Array<{ ifRevision: number | undefined }> = []
  #revisions = new Map<string, number>()
  #queued: Queued[] = []
  #readLatch: Promise<void> | null = null

  /** Replace the test's loaded rows and discard earlier calls and responses. */
  reset(companyId: string, data: AppData): void {
    this.#data = structuredClone(data)
    this.#access = makePlanningAccess()
    this.#today = null
    this.#initialScheduleDate = null
    this.reads.length = 0
    this.#revisions.clear()
    this.#revisions.set(companyId, 0)
    this.calls.length = 0
    this.#queued.length = 0
    this.#readLatch = null
  }

  /** Hold the next read, after it is recorded, until the returned release is called. */
  holdNextRead(): () => void {
    let release = () => {}
    this.#readLatch = new Promise((resolve) => {
      release = resolve
    })
    return release
  }

  /** Replace canonical fixture rows without clearing test response history. The revision advances
   * only when the rows differ, as the server's does for a change a reader could see. */
  updateSource(data: AppData): void {
    if (JSON.stringify(data) !== JSON.stringify(this.#data)) this.#advanceRevisions()
    this.#data = structuredClone(data)
  }

  /**
   * Queue the exact server receipt, optionally with the canonical data, or the rows it changes,
   * that a later read returns.
   */
  respondNext(
    response: Response,
    data?: AppData,
    changed?: (execution: PlanningExecution) => PlanningPatch
  ): void {
    this.#queued.push({
      kind: 'response',
      response,
      ...(data ? { data } : {}),
      ...(changed ? { changed } : {}),
    })
  }

  /** Queue a refusal or transport error without implementing the server's validation rule. */
  failNext(error: unknown): void {
    this.#queued.push({ kind: 'error', error })
  }

  /** Set the canonical access returned by subsequent reads: an Owner who can write, with these overrides. */
  setAccess(overrides: Partial<PlanningAccess>): void {
    this.#access = makePlanningAccess(overrides)
  }

  /** Set the company date returned by subsequent reads, in place of the one read from the clock. */
  setToday(today: ISODate): void {
    this.#today = today
  }

  /** Set the optional first-read scheduler focus returned by the canonical full read. */
  setInitialScheduleDate(date: ISODate | null): void {
    this.#initialScheduleDate = date
  }

  /** The company date a read returns: the set value, or the clock's date in the company's zone. */
  todayFor(companyId: string): ISODate {
    if (this.#today !== null) return this.#today
    const company = this.#data.companies.find((row) => row.id === companyId)
    return resolveCalendarToday(company?.timezone ?? 'Etc/GMT').date
  }

  async read(
    context: PlanningSessionScope,
    signal: AbortSignal,
    { ifRevision }: PlanningReadRequest = {}
  ): Promise<PlanningSnapshot> {
    signal.throwIfAborted()
    this.reads.push({ ifRevision })
    const latch = this.#readLatch
    this.#readLatch = null
    if (latch) {
      await latch
      signal.throwIfAborted()
    }
    const revision = this.#revision(context.companyId)
    const base = {
      revision,
      access: this.#access,
      today: this.todayFor(context.companyId),
    }
    const companyRows = this.#companyRows(context.companyId)
    const isMasquerading = this.#access.actorId !== this.#access.effectiveActorId
    const exampleDataAvailable =
      !isMasquerading &&
      can(this.#access.role, 'members:manage') &&
      isCompanyEmptyOfUserContent(companyRows)
    return ifRevision === revision
      ? { ...base, content: 'unchanged' }
      : {
          ...base,
          content: 'full',
          data: companyRows,
          ...(this.#initialScheduleDate ? { initialScheduleDate: this.#initialScheduleDate } : {}),
          exampleDataAvailable,
        }
  }

  async execute(
    context: PlanningSessionScope,
    execution: PlanningExecution,
    signal: AbortSignal
  ): Promise<PlanningMutationSuccess> {
    signal.throwIfAborted()
    this.calls.push(structuredClone(execution.intent))
    const queued = this.#queued.shift()
    if (queued?.kind === 'error') throw queued.error
    this.#refuseStaleRow(context.companyId, execution)
    const previousRevision = this.#revision(context.companyId)
    const before = this.#companyRows(context.companyId)
    let receipt: PlanningMutationSuccess
    if (queued) {
      receipt = typeof queued.response === 'function' ? queued.response(execution) : queued.response
      if (queued.data) this.#data = structuredClone(queued.data)
      else if (queued.changed) this.#applyPatch(queued.changed(execution))
    } else {
      this.#applySingleRow(context.companyId, execution.intent)
      receipt = makeReceipt(execution.mutationId, previousRevision + 1)
    }
    // Like the server, the receipt carries the rows the write changed.
    const changes = diffRows(before, this.#companyRows(context.companyId))
    this.#revisions.set(context.companyId, receipt.revision)
    receipt = {
      ...receipt,
      changes,
    }
    return structuredClone(receipt)
  }

  /** Like the server, refuses a write when a row it names has moved on since its timestamp. */
  #refuseStaleRow(companyId: string, { intent, expectedUpdatedAt }: PlanningExecution): void {
    const target = expectedUpdatedAt === undefined ? null : findTarget(intent, companyId)
    const named =
      'expectedUpdatedAts' in intent && intent.expectedUpdatedAts
        ? Object.entries(intent.expectedUpdatedAts)
        : []
    const entity = intent.operation.startsWith('timeOff.') ? 'timeOff' : 'allocations'
    const isStale = (table: AppDataKey, id: string, updatedAt: unknown) =>
      this.#rows(table).some((row) => row.id === id && row.updatedAt !== updatedAt)
    if (
      (target && isStale(target.entity, target.id, expectedUpdatedAt)) ||
      named.some(([id, updatedAt]) => isStale(entity, id, updatedAt))
    ) {
      throw new PlanningCacheError(
        'The record changed since it was opened.',
        'E_STALE_REVISION',
        409
      )
    }
  }

  #advanceRevisions(): void {
    for (const [companyId, revision] of this.#revisions) {
      this.#revisions.set(companyId, revision + 1)
    }
  }

  #revision(companyId: string): number {
    return this.#revisions.get(companyId) ?? 0
  }

  #companyRows(companyId: string): AppData {
    const data = createEmptyAppData()
    for (const entity of APP_DATA_KEYS) {
      const rows = this.#rows(entity).filter((row) =>
        entity === 'companies' ? row.id === companyId : row.companyId === companyId
      )
      Object.assign(data, { [entity]: structuredClone(rows) })
    }
    return data
  }

  #rows(entity: AppDataKey): Row[] {
    return this.#data[entity] as unknown as Row[]
  }
  #replaceRows(entity: AppDataKey, rows: Row[]) {
    Object.assign(this.#data, { [entity]: rows })
  }

  #applyPatch(patch: PlanningPatch): void {
    for (const { entity, id } of patch.removed) {
      this.#replaceRows(
        entity,
        this.#rows(entity).filter((row) => row.id !== id)
      )
    }
    for (const { entity, row } of patch.upserts) {
      this.#replaceRows(entity, [
        ...this.#rows(entity).filter((current) => current.id !== row.id),
        structuredClone(row) as unknown as Row,
      ])
    }
  }

  #applySingleRow(companyId: string, intent: PlanningIntent): boolean {
    const nextDisciplineSortOrder = () =>
      this.#rows('disciplines')
        .filter((row) => row.companyId === companyId)
        .reduce((next, row) => Math.max(next, Number(row.sortOrder) + 1), 0)
    const create = (entity: AppDataKey, id: string, fields: object) => {
      const now = new Date().toISOString()
      const row = {
        ...NULLABLE_FIELDS[entity],
        createdAt: now,
        updatedAt: now,
        ...fields,
        id,
        ...(entity === 'companies' ? {} : { companyId }),
      } as Row
      this.#replaceRows(entity, [...this.#rows(entity).filter((current) => current.id !== id), row])
    }
    const update = (entity: AppDataKey, id: string, changes: object) => {
      const previous = this.#rows(entity).find((row) => row.id === id)
      if (!previous) throw new Error(`stub: load ${entity} row ${id} before updating it`)
      const priorMs =
        typeof previous.updatedAt === 'string' ? Date.parse(previous.updatedAt) : Number.NaN
      const nextUpdatedAt = new Date(
        Number.isFinite(priorMs) ? Math.max(Date.now(), priorMs + 1) : Date.now()
      ).toISOString()
      const row = { ...previous, ...changes, updatedAt: nextUpdatedAt }
      this.#replaceRows(
        entity,
        this.#rows(entity).map((current) => (current.id === id ? row : current))
      )
    }
    const remove = (entity: AppDataKey, id: string) => {
      this.#replaceRows(
        entity,
        this.#rows(entity).filter((row) => row.id !== id)
      )
      return true
    }
    switch (intent.operation) {
      case 'allocation.create':
        create('allocations', String(intent.allocation.id), intent.allocation)
        break
      case 'allocation.restoreGroup':
        for (const row of intent.allocations) create('allocations', String(row.id), row)
        break
      case 'allocation.deleteGroup':
        for (const id of intent.ids) remove('allocations', id)
        break
      case 'timeOff.restoreGroup':
        for (const row of intent.timeOff) create('timeOff', String(row.id), row)
        break
      case 'timeOff.deleteGroup':
        for (const id of intent.ids) remove('timeOff', id)
        break
      case 'allocation.update':
        update('allocations', intent.id, intent.changes)
        break
      case 'allocation.reassign': {
        // Mirrors the server: the target and company decide the load the row carries.
        const { id, resourceId, startDate, endDate } = intent
        const existing = this.#rows('allocations').find((row) => row.id === id) as
          Allocation | undefined
        const target = this.#rows('resources').find((row) => row.id === resourceId) as
          Resource | undefined
        const company = this.#rows('companies').find((row) => row.id === companyId) as
          Company | undefined
        if (!existing || !target || !company) {
          throw new Error('stub: load the allocation, target and company before reassigning')
        }
        const hoursPerDay = reconcileReassignedHours({
          current: existing.hoursPerDay,
          target,
          zeroLoadMode: !hasHourlyLoad(company.schedulingMode ?? 'hourly'),
          startDate,
          effectiveWeek: resolveEffectiveWorkingWeek(
            target,
            normalizeCompanyWorkingDays(company.workingDays, company.weekStartsOn === 0 ? 0 : 1)
          ),
        })
        update('allocations', id, { resourceId, startDate, endDate, hoursPerDay })
        break
      }
      case 'allocation.delete':
        if (intent.scope === 'future') {
          throw new Error('stub: queue a response for a series-tail allocation.delete')
        }
        return remove('allocations', intent.id)
      case 'catalogue.create':
        create(
          intent.entity.entity,
          intent.entity.id,
          // Like the server, append a new discipline after the company's highest sort order.
          intent.entity.entity === 'disciplines'
            ? { ...intent.entity.fields, sortOrder: nextDisciplineSortOrder() }
            : intent.entity.fields
        )
        break
      case 'catalogue.update':
        update(intent.entity.entity, intent.entity.id, intent.entity.changes)
        break
      case 'catalogue.delete':
        return remove(intent.entity.entity, intent.entity.id)
      case 'catalogue.archive':
        update(intent.entity.entity, intent.entity.id, { archivedAt: new Date().toISOString() })
        break
      case 'catalogue.restore':
        update(intent.entity.entity, intent.entity.id, { archivedAt: null })
        break
      case 'resource.create':
        create('resources', intent.id, intent.fields)
        break
      case 'resource.update':
        update('resources', intent.id, intent.changes)
        break
      case 'resource.archive':
        update('resources', intent.id, { archivedAt: new Date().toISOString() })
        break
      case 'resource.restore':
        update('resources', intent.id, { archivedAt: null })
        break
      case 'timeOff.create':
        create('timeOff', String(intent.timeOff.id), intent.timeOff)
        break
      case 'timeOff.update':
        update('timeOff', intent.id, intent.changes)
        break
      case 'timeOff.delete':
        return remove('timeOff', intent.id)
      case 'closure.create':
        create('closures', intent.id, intent.fields)
        break
      case 'closure.update':
        update('closures', intent.id, intent.changes)
        break
      case 'closure.delete':
        return remove('closures', intent.id)
      case 'settings.update':
        update('companies', companyId, intent.changes)
        break
      case 'allocation.createGroup':
      case 'allocation.duplicate':
      case 'timeOff.repeat':
        throw new Error(`stub: queue a response for ${intent.operation}`)
    }
    return false
  }
}
