import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { SupportedLanguage } from '@capacitylens/shared/types/entities'
import Company from '#models/company'
import { AuditService } from '#services/audit_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import { createServerRevision } from '#services/planning/server_timestamp'

/** Updates a company's language inside the caller's password-confirmed transaction. */
@inject()
export class CompanyLanguageService {
  #audit: AuditService
  #planningRevisions: PlanningRevisionService

  constructor(audit: AuditService, planningRevisions: PlanningRevisionService) {
    this.#audit = audit
    this.#planningRevisions = planningRevisions
  }

  /** Stores the chosen shipped locale, records an audit entry, and advances planning revision. */
  async updateLanguage(
    trx: TransactionClientContract,
    companyId: string,
    actorId: string,
    language: SupportedLanguage
  ) {
    const company = await Company.query({ client: trx }).where('id', companyId).firstOrFail()
    const updatedAt = createServerRevision(company.updatedAt, Date.now())
    await company.merge({ language, updatedAt }).save()
    await this.#audit.writeAudit(trx, {
      companyId,
      actorId,
      action: 'company.language.update',
      entity: 'companies',
      entityId: companyId,
      fields: ['language'],
    })
    await this.#planningRevisions.advancePlanningRevision(trx, companyId)
  }
}
