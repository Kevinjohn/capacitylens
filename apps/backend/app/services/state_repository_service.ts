import type { AppData } from '@capacitylens/shared/types/entities'
import type { Role } from '@capacitylens/shared/account/types'
import access from '#config/access_control'
import { buildActiveData } from '@capacitylens/shared/domain/lifecycle'
import Company from '#models/company'
import Activity from '#models/activity'
import Allocation from '#models/allocation'
import Client from '#models/client'
import Closure from '#models/closure'
import Discipline from '#models/discipline'
import Phase from '#models/phase'
import Project from '#models/project'
import Resource from '#models/resource'
import TimeOff from '#models/time_off'
import type { BaseModel } from '@adonisjs/lucid/orm'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import { transformRow } from '#transformers/row_transformer'

function serializeRows(rows: InstanceType<typeof BaseModel>[]): Record<string, unknown>[] {
  return rows.map(transformRow)
}

/**
 * The allocation and time-off rows one single-entity planning mutation reaches. Allocations are
 * read by id, with every allocation of the named resources, of the resources the named allocations
 * book, and of their repeat series; time off is read by id and for those same resources.
 */
export interface MutationScope {
  allocationIds: readonly string[]
  resourceIds: readonly string[]
  timeOffIds: readonly string[]
}

/** Reads one company's rows on a given client. */
export class StateRepositoryService {
  /** Whether a role may read the inactive rows: only one that may manage members. */
  mayReadInactive(role: Role): boolean {
    return access.can(role, 'members:manage')
  }

  /**
   * Reads one explicit company slice, refusing a blank company scope.
   * Inactive lifecycle rows are included only when requested.
   */
  async readStateWithClient(
    client: QueryClientContract,
    companyId: string,
    includeInactive = false
  ): Promise<AppData> {
    const data = await this.#readRows(client, companyId)
    return includeInactive ? data : buildActiveData(data)
  }

  /**
   * Reads one company slice for a single-entity mutation: every company, catalogue and closure row,
   * inactive ones included, but only the allocations and time off `scope` reaches.
   */
  readMutationStateWithClient(
    client: QueryClientContract,
    companyId: string,
    scope: MutationScope
  ): Promise<AppData> {
    return this.#readRows(client, companyId, scope)
  }

  async #readRows(
    client: QueryClientContract,
    companyId: string,
    scope?: MutationScope
  ): Promise<AppData> {
    if (companyId.trim() === '') {
      throw new Error('A company scope is required')
    }
    const allocationIds = [...(scope?.allocationIds ?? [])]
    const resourceIds = [...(scope?.resourceIds ?? [])]
    // The resources the named allocations book, and their repeat series, from the stored rows.
    const booked = (column: 'resource_id' | 'series_id') =>
      client
        .from('allocations')
        .select(column)
        .where('company_id', companyId)
        .whereIn('id', allocationIds)
    const allocationRows = Allocation.query({ client })
      .withScopes((scopes) => scopes.forCompany(companyId))
      .if(scope, (query) =>
        query.where((rows) =>
          rows
            .whereIn('id', allocationIds)
            .orWhereIn('resource_id', resourceIds)
            .orWhereIn('resource_id', booked('resource_id'))
            .orWhereIn('series_id', booked('series_id').whereNotNull('series_id'))
        )
      )
      .exec()
    // A scoped read takes the booked resources from the allocations it read, so it reads that
    // table once.
    const timeOffRows = scope
      ? allocationRows.then((rows) => {
          const named = new Set(allocationIds)
          const booking = rows.filter((row) => named.has(row.id)).map((row) => row.resourceId)
          return TimeOff.query({ client })
            .withScopes((scopes) => scopes.forCompany(companyId))
            .where((query) =>
              query
                .whereIn('id', [...scope.timeOffIds])
                .orWhereIn('resource_id', [...new Set([...resourceIds, ...booking])])
            )
            .exec()
        })
      : TimeOff.query({ client })
          .withScopes((scopes) => scopes.forCompany(companyId))
          .exec()
    const [
      companies,
      clients,
      disciplines,
      projects,
      phases,
      resources,
      activities,
      allocations,
      timeOff,
      closures,
    ] = await Promise.all([
      Company.query({ client }).where('id', companyId),
      Client.query({ client }).withScopes((scopes) => scopes.forCompany(companyId)),
      Discipline.query({ client }).withScopes((scopes) => scopes.forCompany(companyId)),
      Project.query({ client }).withScopes((scopes) => scopes.forCompany(companyId)),
      Phase.query({ client }).withScopes((scopes) => scopes.forCompany(companyId)),
      Resource.query({ client }).withScopes((scopes) => scopes.forCompany(companyId)),
      Activity.query({ client }).withScopes((scopes) => scopes.forCompany(companyId)),
      allocationRows,
      timeOffRows,
      Closure.query({ client }).withScopes((scopes) => scopes.forCompany(companyId)),
    ])
    return {
      companies: serializeRows(companies),
      clients: serializeRows(clients),
      disciplines: serializeRows(disciplines),
      projects: serializeRows(projects),
      phases: serializeRows(phases),
      resources: serializeRows(resources),
      activities: serializeRows(activities),
      allocations: serializeRows(allocations),
      timeOff: serializeRows(timeOff),
      closures: serializeRows(closures),
    } as unknown as AppData
  }
}
