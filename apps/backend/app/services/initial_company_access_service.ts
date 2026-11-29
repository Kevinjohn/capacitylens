import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import access from '#config/access_control'
import CompanyPlanningRevision from '#models/company_planning_revision'
import { AuditService } from '#services/audit_service'

/** The first membership and planning metadata of a new company. */
@inject()
export class InitialCompanyAccessService {
  #audit: AuditService

  constructor(audit: AuditService) {
    this.#audit = audit
  }

  /** Creates the first membership and planning metadata inside the company graph transaction. */
  async initializeCompanyAccess(
    trx: TransactionClientContract,
    input: { companyId: string; ownerId: string; actorId: string | null; now: string }
  ) {
    await access.memberships.createFirstMember({
      scopeId: input.companyId,
      userId: input.ownerId,
      trx,
    })
    await CompanyPlanningRevision.create(
      { companyId: input.companyId, revision: 1 },
      { client: trx }
    )
    await this.#audit.writeAudit(
      trx,
      {
        companyId: input.companyId,
        actorId: input.actorId,
        action: 'company.initialized',
        entity: 'company',
        entityId: input.companyId,
        fields: ['company', 'owner'],
      },
      input.now
    )
  }
}
