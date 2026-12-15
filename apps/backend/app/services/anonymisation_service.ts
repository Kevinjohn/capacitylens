import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { obfuscateResource } from '@capacitylens/shared/domain/lifecycle'
import type { Resource as ResourceRow } from '@capacitylens/shared/types/entities'
import Allocation from '#models/allocation'
import Resource from '#models/resource'
import TimeOff from '#models/time_off'
import { rowAttributes } from '#services/models/row_attributes'
import { StateRepositoryService } from '#services/state_repository_service'
import { AuditService } from '#services/audit_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import { createServerRevision } from '#services/planning/server_timestamp'

/** Resource anonymisation in the caller's transaction. */
@inject()
export class AnonymisationService {
  #stateRepository: StateRepositoryService
  #audit: AuditService
  #planningRevisions: PlanningRevisionService

  constructor(
    stateRepository: StateRepositoryService,
    audit: AuditService,
    planningRevisions: PlanningRevisionService
  ) {
    this.#stateRepository = stateRepository
    this.#audit = audit
    this.#planningRevisions = planningRevisions
  }

  /** Scrubs planning identity in the caller's transaction. */
  async anonymiseResources(
    trx: TransactionClientContract,
    companyId: string,
    actorId: string,
    resourceId?: string
  ) {
    const state = await this.#stateRepository.readStateWithClient(trx, companyId, true)
    const resources = resourceId
      ? state.resources.filter((resource) => resource.id === resourceId)
      : state.resources
    if (resourceId && resources.length === 0) return false
    const ids = resources.map((resource) => resource.id)
    const stored = new Map<string, Resource>()
    for (let start = 0; start < ids.length; start += 500) {
      const rows = await Resource.query({ client: trx })
        .withScopes((scopes) => scopes.forCompany(companyId))
        .whereIn('id', ids.slice(start, start + 500))
      for (const row of rows) stored.set(row.id, row)
    }
    for (const resource of resources) {
      const row = stored.get(resource.id)
      if (!row) throw new Error('An anonymised resource is missing from its company.')
      const scrubbed = obfuscateResource(resource as ResourceRow)
      await row
        .merge(
          rowAttributes(Resource, {
            ...scrubbed,
            avatarUrl: null,
            updatedAt: createServerRevision(resource.updatedAt, Date.now()),
          })
        )
        .save()
    }
    for (const Model of [Allocation, TimeOff]) {
      for (let start = 0; start < ids.length; start += 500) {
        const noted = await Model.query({ client: trx })
          .withScopes((scopes) => scopes.forCompany(companyId))
          .whereIn('resource_id', ids.slice(start, start + 500))
          .whereNotNull('note')
        for (const dependent of noted) {
          const updatedAt = createServerRevision(dependent.updatedAt, Date.now())
          await dependent.merge({ note: null, updatedAt }).save()
        }
      }
    }
    await this.#audit.writeAudit(trx, {
      companyId,
      actorId,
      action: 'anonymise',
      entity: resourceId ? 'resources' : 'companies',
      entityId: resourceId ?? companyId,
      fields: ['name', 'jobTitle', 'avatarUrl', 'allocations.note', 'timeOff.note'],
    })
    await this.#planningRevisions.advancePlanningRevision(trx, companyId)
    return true
  }
}
