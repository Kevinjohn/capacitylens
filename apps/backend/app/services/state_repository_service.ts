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
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import type {
  LucidModel,
  ModelObject,
  ModelQueryBuilderContract,
} from '@adonisjs/lucid/types/model'
import { transformStoredRows } from '#transformers/row_transformer'
import InvariantViolationException from '#exceptions/invariant_violation_exception'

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
      throw new InvariantViolationException('A company scope is required')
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
    const allocationRows = this.#readTransformed(() =>
      Allocation.query({ client })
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
    )
    // A scoped read takes the booked resources from the allocations it read, so it reads that
    // table once.
    const timeOffRows = scope
      ? allocationRows.then((rows) => {
          const named = new Set(allocationIds)
          const booking = rows
            .filter((row) => named.has(row.id))
            .map((row) => String(row.resourceId))
          return this.#readTransformed(() =>
            TimeOff.query({ client })
              .withScopes((scopes) => scopes.forCompany(companyId))
              .where((query) =>
                query
                  .whereIn('id', [...scope.timeOffIds])
                  .orWhereIn('resource_id', [...new Set([...resourceIds, ...booking])])
              )
          )
        })
      : this.#readTransformed(() =>
          TimeOff.query({ client }).withScopes((scopes) => scopes.forCompany(companyId))
        )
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
      this.#readTransformed(() => Company.query({ client }).where('id', companyId)),
      this.#readTransformed(() =>
        Client.query({ client }).withScopes((scopes) => scopes.forCompany(companyId))
      ),
      this.#readTransformed(() =>
        Discipline.query({ client }).withScopes((scopes) => scopes.forCompany(companyId))
      ),
      this.#readTransformed(() =>
        Project.query({ client }).withScopes((scopes) => scopes.forCompany(companyId))
      ),
      this.#readTransformed(() =>
        Phase.query({ client }).withScopes((scopes) => scopes.forCompany(companyId))
      ),
      this.#readTransformed(() =>
        Resource.query({ client }).withScopes((scopes) => scopes.forCompany(companyId))
      ),
      this.#readTransformed(() =>
        Activity.query({ client }).withScopes((scopes) => scopes.forCompany(companyId))
      ),
      allocationRows,
      timeOffRows,
      this.#readTransformed(() =>
        Closure.query({ client }).withScopes((scopes) => scopes.forCompany(companyId))
      ),
    ])
    return {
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
    } as unknown as AppData
  }

  /**
   * Reads a model query's rows in their wire shape without building a model instance per row,
   * through the row transformer and the model's column options. Lucid runs fetch hooks only on a
   * query that builds models, so this runs the model's own `before:fetch` hooks first: they refuse
   * a read without an explicit company scope and apply the soft-delete filter in the query's mode.
   * It builds the query itself, so a query that throws while it is built rejects this read instead
   * of leaving reads that already started with no handler.
   */
  async #readTransformed<Model extends LucidModel>(
    build: () => ModelQueryBuilderContract<Model, unknown>
  ): Promise<ModelObject[]> {
    const query = build()
    await query.model.$hooks.runner('before:fetch').run(query)
    return transformStoredRows(query.model, await query.pojo<ModelObject>())
  }
}
