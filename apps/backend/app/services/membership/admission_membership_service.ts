import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import { AdmissionRuleService } from '#services/account_kit/admission_rule_service'
import access from '#config/access_control'
import { AuditService } from '#services/audit_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import CompanySetupRequiredException from '#exceptions/company_setup_required_exception'
import MembershipSuspendedException from '#exceptions/membership_suspended_exception'
import { InstallationCompanyService } from '#services/installation_company_service'

/** Company membership for an identity the Account Kit has admitted. */
@inject()
export class AdmissionMembershipService {
  #admissionRules: AdmissionRuleService
  #audit: AuditService
  #planningRevisions: PlanningRevisionService
  #installationCompany: InstallationCompanyService

  constructor(
    admissionRules: AdmissionRuleService,
    audit: AuditService,
    planningRevisions: PlanningRevisionService,
    installationCompany: InstallationCompanyService
  ) {
    this.#admissionRules = admissionRules
    this.#audit = audit
    this.#planningRevisions = planningRevisions
    this.#installationCompany = installationCompany
  }

  /**
   * Gives an admitted identity its company membership once. Invited people already received theirs
   * on acceptance; this covers operator-granted evidence and approved sign-ups. The role comes
   * from recorded invitation evidence when it is assignable, otherwise Viewer. An existing
   * membership is returned unchanged; a suspended one is never restored here.
   */
  async completeMembership(userId: string, trx: TransactionClientContract) {
    const memberships = await access.memberships.listForUser(userId, trx)
    const active = memberships.find((membership) => membership.status === 'active')
    if (active) {
      return { companyId: String(active.scopeId), role: String(active.role), created: false }
    }
    if (memberships.length > 0) {
      throw new MembershipSuspendedException()
    }
    const companyId = await this.#installationCompany.getInstallationCompanyId(trx)
    if (!companyId) {
      throw new CompanySetupRequiredException()
    }
    const role = await this.#grant(companyId, userId, userId, trx)
    return { companyId, role, created: true }
  }

  /**
   * Gives a person an Owner or Admin has just approved their membership, so they enter the
   * application without a separate join step and appear in Members at once. Does nothing before
   * any company exists, when several exist and none is named, while Account Admission still refuses
   * the person (for example an address outside the allowed domains), or when any membership row
   * exists: a suspended one is never restored by approval. The address confirmation is not checked
   * here; sign-in still requires it.
   */
  async grantMembershipOnApproval(
    userId: string,
    actorId: string,
    trx: TransactionClientContract,
    companyId?: string
  ) {
    const existingMemberships = await access.memberships.listForUser(userId, trx)
    if (existingMemberships.length > 0) return null
    const targetCompanyId = companyId ?? (await this.#installationCompany.getSoleCompanyId(trx))
    if (!targetCompanyId) return null
    if (!(await admission.isAdmitted(userId, trx))) return null
    const role = await this.#grant(targetCompanyId, userId, actorId, trx)
    return { companyId: targetCompanyId, role }
  }

  /**
   * Retries the grant an Owner or Admin's approval makes, for a person who was approved but got no
   * membership, because the grant failed or admission still refused them. The approver recorded with
   * the approval is the grant's actor again, and every rule of `grantMembershipOnApproval` applies.
   * An operator approval records no approver and never granted, so it is left to the membership
   * step, as is an approval whose approver has since been deleted, which is logged because a grant
   * was missed. The grant is for the company recorded with the approval. An approval that recorded
   * none is granted only while one company exists; with several, that is logged too.
   */
  async grantMembershipMissedOnApproval(userId: string, trx: TransactionClientContract) {
    const record = await admission.record(userId, trx)
    const approval = record?.approval
    if (approval?.status !== 'approved' || approval.actorKind === 'operator') return null
    const user = await trx.from('users').where('id', userId).select('approved_company_id').first()
    const companyId: string | undefined = user?.approved_company_id ?? undefined
    if (!companyId && (await this.#installationCompany.hasMultipleCompanies(trx))) {
      logger.warn(
        { code: 'ADMISSION_MEMBERSHIP_RETRY_COMPANY_UNKNOWN', userId },
        'Membership grant retry cannot tell which company approved the person; nothing is granted'
      )
      return null
    }
    if (approval.actorId === null) {
      logger.warn(
        { code: 'ADMISSION_MEMBERSHIP_RETRY_APPROVER_DELETED', userId },
        'Membership grant retry has no approver; the person completes membership themselves'
      )
      return null
    }
    return this.grantMembershipOnApproval(userId, String(approval.actorId), trx, companyId)
  }

  /** Grants the evidence role, or Viewer, and records who completed the admission. */
  async #grant(companyId: string, userId: string, actorId: string, trx: TransactionClientContract) {
    // The Account Admission record keeps the invited role as evidence.
    const evidence = await admission.record(userId, trx)
    const invited = evidence?.invitation?.role
    const role = this.#admissionRules.isInvitableRole(invited) ? invited : 'viewer'
    await access.memberships.grant({ scopeId: companyId, userId, role, trx })
    await this.#audit.writeAudit(trx, {
      companyId,
      actorId,
      action: 'admission.completed',
      entity: 'membership',
      entityId: userId,
      fields: ['role'],
    })
    await this.#planningRevisions.advancePlanningRevision(trx, companyId)
    return role
  }

  /** Whether any company exists while this identity has no membership row in any company. */
  async isMembershipRequired(userId: string, trx: TransactionClientContract) {
    return (
      !(await this.#installationCompany.hasNoCompany(trx)) &&
      !(await trx.from(access.config.membershipsTable).where('user_id', userId).first())
    )
  }
}
